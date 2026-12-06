// Integração com o Mercado Pago — Checkout Pro (página de pagamento do próprio Mercado Pago).
// Autenticação: Bearer com o Access Token da aplicação (env MP_ACCESS_TOKEN).
import { buscarVariacao, buscarFonte, LIMITES } from './catalog.js';
import { fetchComPrazo } from './http.js';

export const MP_URL_PADRAO = 'https://api.mercadopago.com';

export class ErroMercadoPago extends Error {
  constructor(mensagem, status = 0, detalhes = null) {
    super(mensagem);
    this.status = status;
    this.detalhes = detalhes;
  }
}

const base = (env) => (env.MP_API_URL || MP_URL_PADRAO).replace(/\/+$/, '');
const reais = (centavos) => Number((centavos / 100).toFixed(2));

/**
 * Monta o corpo de POST /checkout/preferences.
 * O frete vai como um item (assim o valor pago no Mercado Pago é exatamente o total do pedido).
 * Todos os valores vêm do servidor (catálogo + cotação refeita) — nunca do navegador.
 */
export function montarPreferencia(env, pedido, { origem } = {}) {
  const site = (origem || env.SITE_URL || '').replace(/\/+$/, '');
  if (!/^https?:\/\//.test(site)) throw new ErroMercadoPago('SITE_URL não configurada.');

  const items = pedido.itens.map((item, indice) => {
    const variacao = buscarVariacao(item.variacao);
    const fonte = buscarFonte(item.fonte);
    return {
      id: `${variacao.id}-${indice + 1}`,
      title: `Kit 150 etiquetas para lápis — ${variacao.nome}`.slice(0, 250),
      description: `Fonte ${fonte.nome} · ${item.nomes.join(' / ')}`.slice(0, 250),
      category_id: 'others',
      quantity: item.quantidade,
      currency_id: 'BRL',
      unit_price: reais(variacao.precoCentavos),
    };
  });
  if (pedido.frete.precoCentavos > 0) {
    items.push({
      id: 'frete',
      title: `Frete ${pedido.frete.servico}${pedido.frete.transportadora ? ` (${pedido.frete.transportadora})` : ''}`.slice(0, 250),
      category_id: 'others',
      quantity: 1,
      currency_id: 'BRL',
      unit_price: reais(pedido.frete.precoCentavos),
    });
  }

  const [primeiroNome, ...resto] = pedido.cliente.nome.split(' ');
  const voltar = `${site}/obrigado?pedido=${encodeURIComponent(pedido.codigo)}`;
  const corpo = {
    items,
    payer: {
      name: primeiroNome,
      surname: resto.join(' '),
      email: pedido.cliente.email,
      phone: { area_code: pedido.cliente.telefone.slice(0, 2), number: pedido.cliente.telefone.slice(2) },
      identification: { type: 'CPF', number: pedido.cliente.cpf },
      address: { zip_code: pedido.endereco.cep, street_name: pedido.endereco.logradouro, street_number: pedido.endereco.numero },
    },
    back_urls: { success: voltar, pending: voltar, failure: voltar },
    auto_return: 'approved',
    external_reference: pedido.codigo,
    statement_descriptor: 'PRINTLAB',
    // Sem boleto nem pagamento em lotérica: só Pix, cartão e saldo do Mercado Pago.
    payment_methods: {
      installments: LIMITES.parcelasSemJuros,
      default_installments: 1,
      excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }],
    },
    metadata: { codigo: pedido.codigo },
  };
  // O Mercado Pago só aceita notification_url pública (https). Em desenvolvimento local fica de fora.
  if (site.startsWith('https://')) corpo.notification_url = `${site}/api/webhooks/mercadopago`;
  return corpo;
}

async function chamar(env, metodo, caminho, corpo) {
  if (!env.MP_ACCESS_TOKEN) throw new ErroMercadoPago('MP_ACCESS_TOKEN não configurado.');
  let resposta;
  try {
    resposta = await fetchComPrazo(`${base(env)}${caminho}`, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`,
        Accept: 'application/json',
        ...(corpo ? { 'Content-Type': 'application/json' } : {}),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
    }, 15000);
  } catch (falha) {
    throw new ErroMercadoPago(`Mercado Pago inacessível: ${falha?.message || falha}`);
  }
  let dados = null;
  try { dados = await resposta.json(); } catch { /* corpo vazio ou não-JSON */ }
  if (!resposta.ok) throw new ErroMercadoPago(`Mercado Pago respondeu ${resposta.status}.`, resposta.status, dados);
  if (!dados || typeof dados !== 'object') throw new ErroMercadoPago('Resposta inválida do Mercado Pago.', resposta.status);
  return dados;
}

/** O link de pagamento precisa ser https (ou localhost, no desenvolvimento com o simulador). */
export function urlDeCheckoutSegura(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname));
  } catch {
    return false;
  }
}

/** Cria a preferência e devolve { id, urlCheckout }. */
export async function criarPreferencia(env, corpo) {
  const dados = await chamar(env, 'POST', '/checkout/preferences', corpo);
  // Com credenciais de teste antigas pode ser preciso o link de sandbox (MP_USAR_SANDBOX=1).
  const urlCheckout = env.MP_USAR_SANDBOX === '1' ? dados.sandbox_init_point : dados.init_point;
  if (!dados.id || !urlCheckout || !urlDeCheckoutSegura(urlCheckout)) {
    throw new ErroMercadoPago('O Mercado Pago não devolveu o link de pagamento.', 200, dados);
  }
  return { id: String(dados.id), urlCheckout };
}

export async function obterPagamento(env, id) {
  if (!/^\d{1,20}$/.test(String(id))) throw new ErroMercadoPago('ID de pagamento inválido.');
  return chamar(env, 'GET', `/v1/payments/${id}`);
}

/** Todos os pagamentos feitos para um pedido (pela referência externa = código do pedido). */
export async function pagamentosDoPedido(env, codigo) {
  const busca = new URLSearchParams({ external_reference: codigo, sort: 'date_created', criteria: 'desc', limit: '30' });
  const dados = await chamar(env, 'GET', `/v1/payments/search?${busca}`);
  const lista = Array.isArray(dados.results) ? dados.results : [];
  // Só aceita pagamentos que são de fato deste pedido.
  return lista.filter((p) => p && p.external_reference === codigo);
}

const METODO = { credit_card: 'credit_card', debit_card: 'debit_card', bank_transfer: 'pix', ticket: 'boleto', account_money: 'account_money' };

/**
 * Situação do pedido a partir dos pagamentos consultados NA API (nunca do corpo do webhook):
 * 'paid' | 'pending' | 'failed' | 'refunded' | 'divergente'.
 */
export function situacaoDosPagamentos(pagamentos, totalEsperadoCentavos) {
  const lista = Array.isArray(pagamentos) ? pagamentos : [];
  const metodoDe = (p) => METODO[p?.payment_type_id] || p?.payment_type_id || null;
  const aprovados = lista.filter((p) => p.status === 'approved');
  if (aprovados.length) {
    const pago = aprovados.reduce((soma, p) => soma + Math.round((Number(p.transaction_amount) || 0) * 100), 0);
    const metodo = metodoDe(aprovados[0]);
    return pago < totalEsperadoCentavos ? { situacao: 'divergente', metodo, pago } : { situacao: 'paid', metodo, pago };
  }
  const devolvido = lista.find((p) => p.status === 'refunded' || p.status === 'charged_back');
  if (devolvido) return { situacao: 'refunded', metodo: metodoDe(devolvido) };
  const pendente = lista.find((p) => ['pending', 'in_process', 'authorized', 'in_mediation'].includes(p.status));
  if (pendente) return { situacao: 'pending', metodo: metodoDe(pendente) };
  if (lista.length && lista.every((p) => p.status === 'rejected' || p.status === 'cancelled')) {
    return { situacao: 'failed', metodo: metodoDe(lista[0]) };
  }
  return { situacao: 'pending', metodo: null };
}

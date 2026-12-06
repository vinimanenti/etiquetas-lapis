// Integração com a API v5 do Pagar.me (checkout hospedado).
// Autenticação: Basic com a secret key como usuário e senha vazia.
import { buscarVariacao, buscarFonte, parcelas, PRODUTO } from './catalog.js';
import { fetchComPrazo } from './http.js';

export const PAGARME_URL_PADRAO = 'https://api.pagar.me/core/v5';
export const CHECKOUT_EXPIRA_MIN = 120; // validade do link de checkout (minutos)
export const PIX_EXPIRA_S = 3600; // validade do QR Code Pix (segundos)
export const BOLETO_VENCE_DIAS = 3;

export class ErroPagarme extends Error {
  constructor(mensagem, status = 0, detalhes = null) {
    super(mensagem);
    this.status = status;
    this.detalhes = detalhes;
  }
}

export function autenticacaoBasica(chaveSecreta) {
  return 'Basic ' + btoa(`${chaveSecreta}:`);
}

function base(env) {
  return (env.PAGARME_API_URL || PAGARME_URL_PADRAO).replace(/\/+$/, '');
}

function telefonePagarme(telefone) {
  return { country_code: '55', area_code: telefone.slice(0, 2), number: telefone.slice(2) };
}

function enderecoPagarme(endereco) {
  return {
    // Formato recomendado pelo Pagar.me: "Número, Rua, Bairro".
    line_1: `${endereco.numero}, ${endereco.logradouro}, ${endereco.bairro}`.slice(0, 256),
    line_2: endereco.complemento || undefined,
    zip_code: endereco.cep,
    city: endereco.cidade,
    state: endereco.uf,
    country: 'BR',
  };
}

/**
 * Monta o corpo de POST /orders.
 * `pedido` = { codigo, itens, cliente, endereco, frete: { servico, transportadora, precoCentavos }, subtotalCentavos, totalCentavos }
 * Todos os valores vêm do servidor (catálogo + cotação refeita) — nunca do navegador.
 */
export function montarPedido(env, pedido, { agora = new Date(), origem } = {}) {
  const site = (origem || env.SITE_URL || '').replace(/\/+$/, '');
  if (!/^https?:\/\//.test(site)) throw new ErroPagarme('SITE_URL não configurada.');
  // Alternativa de configuração: enviar o frete como item (ver README, seção Pagar.me).
  const freteComoItem = env.PAGARME_FRETE_COMO_ITEM === '1';

  const items = pedido.itens.map((item, indice) => {
    const variacao = buscarVariacao(item.variacao);
    const fonte = buscarFonte(item.fonte);
    return {
      code: `${variacao.id}-${indice + 1}`,
      amount: variacao.precoCentavos,
      quantity: item.quantidade,
      description: `Kit 150 etiquetas ${variacao.nome} (${fonte.nome})`.slice(0, 256),
    };
  });
  if (freteComoItem && pedido.frete.precoCentavos > 0) {
    items.push({ code: 'frete', amount: pedido.frete.precoCentavos, quantity: 1, description: `Frete ${pedido.frete.servico}`.slice(0, 256) });
  }

  const endereco = enderecoPagarme(pedido.endereco);
  const telefone = telefonePagarme(pedido.cliente.telefone);
  const vencimentoBoleto = new Date(agora.getTime() + BOLETO_VENCE_DIAS * 24 * 3600 * 1000).toISOString();

  return {
    code: pedido.codigo,
    closed: true,
    items,
    customer: {
      name: pedido.cliente.nome,
      email: pedido.cliente.email,
      type: 'individual',
      document: pedido.cliente.cpf,
      document_type: 'CPF',
      phones: { mobile_phone: telefone },
      address: endereco,
    },
    shipping: {
      amount: freteComoItem ? 0 : pedido.frete.precoCentavos,
      description: `${pedido.frete.servico}${pedido.frete.transportadora ? ' — ' + pedido.frete.transportadora : ''}`.slice(0, 256),
      recipient_name: pedido.cliente.nome,
      recipient_phone: `55${pedido.cliente.telefone}`,
      address: endereco,
    },
    payments: [
      {
        payment_method: 'checkout',
        amount: pedido.totalCentavos,
        checkout: {
          expires_in: CHECKOUT_EXPIRA_MIN,
          billing_address_editable: false,
          customer_editable: true,
          accepted_payment_methods: ['credit_card', 'pix', 'boleto'],
          success_url: `${site}/obrigado?pedido=${encodeURIComponent(pedido.codigo)}`,
          skip_checkout_success_page: false,
          billing_address: endereco,
          credit_card: {
            capture: true,
            statement_descriptor: 'PRINTLAB',
            installments: parcelas(pedido.totalCentavos),
          },
          pix: { expires_in: PIX_EXPIRA_S },
          boleto: {
            due_at: vencimentoBoleto,
            instructions: `Pedido ${pedido.codigo} — ${PRODUTO.nome}. Não receber após o vencimento.`.slice(0, 256),
          },
        },
      },
    ],
    metadata: { codigo: pedido.codigo, origem: 'escolar.printlabdtf.com.br' },
  };
}

async function chamar(env, metodo, caminho, corpo) {
  if (!env.PAGARME_SECRET_KEY) throw new ErroPagarme('PAGARME_SECRET_KEY não configurada.');
  let resposta;
  try {
    resposta = await fetchComPrazo(`${base(env)}${caminho}`, {
      method: metodo,
      headers: {
        Authorization: autenticacaoBasica(env.PAGARME_SECRET_KEY),
        Accept: 'application/json',
        ...(corpo ? { 'Content-Type': 'application/json' } : {}),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
    }, 15000);
  } catch (falha) {
    throw new ErroPagarme(`Pagar.me inacessível: ${falha?.message || falha}`);
  }
  let dados = null;
  try { dados = await resposta.json(); } catch { /* corpo vazio ou não-JSON */ }
  if (!resposta.ok) throw new ErroPagarme(`Pagar.me respondeu ${resposta.status}.`, resposta.status, dados);
  if (!dados || typeof dados !== 'object') throw new ErroPagarme('Resposta inválida do Pagar.me.', resposta.status);
  return dados;
}

/** A URL do checkout precisa ser https (ou localhost, no ambiente de desenvolvimento com mock). */
export function urlDeCheckoutSegura(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname));
  } catch {
    return false;
  }
}

/** Cria o pedido e devolve { id, urlCheckout, valor }. */
export async function criarPedido(env, corpo) {
  const dados = await chamar(env, 'POST', '/orders', corpo);
  const urlCheckout = dados.checkouts?.[0]?.payment_url;
  if (!dados.id || !urlCheckout || !urlDeCheckoutSegura(urlCheckout)) {
    throw new ErroPagarme('O Pagar.me não devolveu a URL do checkout.', 200, dados);
  }
  return { id: String(dados.id), urlCheckout, valor: dados.amount, bruto: dados };
}

export async function obterPedido(env, id) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(String(id))) throw new ErroPagarme('ID de pedido inválido.');
  return chamar(env, 'GET', `/orders/${id}`);
}

/**
 * Interpreta o pedido consultado NA API (nunca o corpo do webhook) e diz em que
 * situação de pagamento ele está: 'paid' | 'pending' | 'failed' | 'canceled' | 'refunded' | 'divergente'.
 */
export function situacaoDoPagamento(remoto, totalEsperadoCentavos) {
  const cobrancas = Array.isArray(remoto?.charges) ? remoto.charges : [];
  const pagas = cobrancas.filter((c) => c.status === 'paid' || c.status === 'overpaid');
  const reembolsadas = cobrancas.filter((c) => c.status === 'refunded' || c.status === 'chargedback');
  const ultima = cobrancas[cobrancas.length - 1];
  const metodo = (pagas[0] || ultima)?.payment_method || null;

  if (reembolsadas.length && !pagas.length) return { situacao: 'refunded', metodo };
  if (remoto?.status === 'paid') {
    const pago = pagas.length
      ? pagas.reduce((soma, c) => soma + (Number(c.paid_amount ?? c.amount) || 0), 0)
      : Number(remoto.amount) || 0;
    if (pago < totalEsperadoCentavos) return { situacao: 'divergente', metodo, pago };
    return { situacao: 'paid', metodo, pago };
  }
  if (remoto?.status === 'canceled') return { situacao: 'canceled', metodo };
  if (remoto?.status === 'failed') return { situacao: 'failed', metodo };
  return { situacao: 'pending', metodo };
}

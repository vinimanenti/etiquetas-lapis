import { afterEach, describe, expect, it, vi } from 'vitest';
import { cotarFrete, interpretarCotacao, montarCorpoCotacao } from '../functions/_lib/frenet.js';
import { criarPedido, montarPedido, situacaoDoPagamento } from '../functions/_lib/pagarme.js';
import { autenticarWebhook, interpretarEvento } from '../functions/_lib/webhook.js';
import { criarSessao, verificarSessao } from '../functions/_lib/sessao.js';
import { celulaCsv, gerarCsvLapis } from '../functions/_lib/csv.js';

afterEach(() => vi.unstubAllGlobals());
const env = { ORIGEM_CEP: '17400-000', FRENET_TOKEN: 'tok', PAGARME_SECRET_KEY: 'sk_test_x', SITE_URL: 'https://escolar.printlabdtf.com.br', WEBHOOK_USER: 'pg', WEBHOOK_PASS: 'segredo-longo', SESSION_SECRET: 'x'.repeat(32) };

describe('Frenet', () => {
  it('monta o corpo da cotação com o pacote por kit', () => {
    const corpo = montarCorpoCotacao(env, { cepDestino: '01001-000', subtotalCentavos: 4980, quantidade: 2 });
    expect(corpo).toMatchObject({ SellerCEP: '17400000', RecipientCEP: '01001000', ShipmentInvoiceValue: 49.8 });
    expect(corpo.ShippingItemArray[0]).toMatchObject({ Quantity: 2, Weight: 0.05 });
  });
  it('descarta serviços com erro e soma os dias de produção', () => {
    const opcoes = interpretarCotacao({ ShippingSevicesArray: [
      { ServiceCode: '1', ServiceDescription: 'SEDEX', ShippingPrice: '25.10', DeliveryTime: '2', Error: false },
      { ServiceCode: '2', ServiceDescription: 'PAC', ShippingPrice: '15,00', DeliveryTime: '6', Error: false },
      { ServiceCode: '3', ShippingPrice: '1', DeliveryTime: '1', Error: true },
    ] });
    expect(opcoes.map((o) => [o.codigo, o.precoCentavos, o.prazoTotalDias])).toEqual([['2', 1500, 9], ['1', 2510, 5]]);
  });
  it('chama a API com o token e trata falha', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ShippingSevicesArray: [{ ServiceCode: '1', ServiceDescription: 'PAC', ShippingPrice: 10, DeliveryTime: 5 }] })));
    vi.stubGlobal('fetch', fetchFalso);
    const opcoes = await cotarFrete(env, { cepDestino: '01001000', subtotalCentavos: 2490, quantidade: 1 });
    expect(opcoes[0].precoCentavos).toBe(1000);
    expect(fetchFalso.mock.calls[0][1].headers.token).toBe('tok');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('erro', { status: 500 })));
    await expect(cotarFrete(env, { cepDestino: '01001000', subtotalCentavos: 2490, quantidade: 1 })).rejects.toThrow();
  });
});

describe('Pagar.me', () => {
  const pedido = {
    codigo: 'ELABCDEFGH',
    itens: [{ variacao: 'vinil-branco', fonte: 'cursiva', nomes: ['Ana'], quantidade: 2 }],
    cliente: { nome: 'Maria Souza', email: 'm@e.com', cpf: '52998224725', telefone: '14998123456' },
    endereco: { cep: '17400000', logradouro: 'Rua A', numero: '10', complemento: '', bairro: 'Centro', cidade: 'Garça', uf: 'SP' },
    frete: { servico: 'PAC', transportadora: 'Correios', precoCentavos: 1500 },
    subtotalCentavos: 4980, totalCentavos: 6480,
  };
  it('monta o pedido de checkout com valores do servidor', () => {
    const corpo = montarPedido(env, pedido);
    expect(corpo.code).toBe('ELABCDEFGH');
    expect(corpo.items).toEqual([expect.objectContaining({ amount: 2490, quantity: 2 })]);
    expect(corpo.shipping.amount).toBe(1500);
    const pagamento = corpo.payments[0];
    expect(pagamento.amount).toBe(6480);
    expect(pagamento.checkout.accepted_payment_methods).toEqual(['credit_card', 'pix', 'boleto']);
    expect(pagamento.checkout.success_url).toBe('https://escolar.printlabdtf.com.br/obrigado?pedido=ELABCDEFGH');
    expect(pagamento.checkout.credit_card.installments.length).toBe(4);
  });
  it('cria o pedido com Basic Auth e exige URL https do checkout', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'or_1', amount: 6480, checkouts: [{ payment_url: 'https://pagar.me/c/1' }] })));
    vi.stubGlobal('fetch', fetchFalso);
    const criado = await criarPedido(env, montarPedido(env, pedido));
    expect(criado).toMatchObject({ id: 'or_1', urlCheckout: 'https://pagar.me/c/1' });
    expect(fetchFalso.mock.calls[0][1].headers.Authorization).toBe('Basic ' + btoa('sk_test_x:'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'or_2', checkouts: [{ payment_url: 'javascript:alert(1)' }] }))));
    await expect(criarPedido(env, montarPedido(env, pedido))).rejects.toThrow();
  });
  it('só considera pago quando o valor pago cobre o total', () => {
    expect(situacaoDoPagamento({ status: 'paid', charges: [{ status: 'paid', paid_amount: 6480, payment_method: 'pix' }] }, 6480)).toMatchObject({ situacao: 'paid', metodo: 'pix' });
    expect(situacaoDoPagamento({ status: 'paid', charges: [{ status: 'paid', paid_amount: 100 }] }, 6480).situacao).toBe('divergente');
    expect(situacaoDoPagamento({ status: 'pending', charges: [] }, 6480).situacao).toBe('pending');
    expect(situacaoDoPagamento({ status: 'canceled', charges: [{ status: 'refunded' }] }, 6480).situacao).toBe('refunded');
  });
});

describe('webhook e sessão', () => {
  const requisicao = (auth) => new Request('https://x/api/webhooks/pagarme', { method: 'POST', headers: auth ? { Authorization: auth } : {} });
  it('autentica o webhook com Basic Auth', async () => {
    expect(await autenticarWebhook(requisicao('Basic ' + btoa('pg:segredo-longo')), env)).toBe(true);
    expect(await autenticarWebhook(requisicao('Basic ' + btoa('pg:errada')), env)).toBe(false);
    expect(await autenticarWebhook(requisicao(null), env)).toBe(false);
    expect(await autenticarWebhook(requisicao('Basic ' + btoa('pg:segredo-longo')), { ...env, WEBHOOK_PASS: '' })).toBe(false);
  });
  it('extrai só o necessário do evento', () => {
    expect(interpretarEvento({ id: 'hook_1', type: 'order.paid', data: { id: 'or_1', status: 'paid' } })).toEqual({ tipo: 'order.paid', idEvento: 'hook_1', idPedido: 'or_1' });
    expect(interpretarEvento({ id: 'hook_2', type: 'charge.refunded', data: { id: 'ch_1', order: { id: 'or_9' } } }).idPedido).toBe('or_9');
    expect(interpretarEvento({ id: 'hook_3', type: 'order.paid', data: { id: '../x' } })).toBeNull();
  });
  it('assina e expira a sessão do painel', async () => {
    const agora = Date.now();
    const token = await criarSessao(env.SESSION_SECRET, agora, 60);
    expect(await verificarSessao(env.SESSION_SECRET, token, agora)).toBe(true);
    expect(await verificarSessao(env.SESSION_SECRET, token, agora + 61000)).toBe(false);
    expect(await verificarSessao('y'.repeat(32), token, agora)).toBe(false);
    const [exp, assinatura] = token.split('.');
    expect(await verificarSessao(env.SESSION_SECRET, `${Number(exp) + 999}.${assinatura}`, agora)).toBe(false);
  });
});

describe('CSV da aba Lápis', () => {
  it('gera uma linha por cartela com IDs únicos', () => {
    const csv = gerarCsvLapis([
      { codigo: 'ELAAAAAAAA', kits: [{ nome_1: 'Ana', nome_2: '', nome_3: '', quantidade: 1, variacao_nome: 'Vinil Branco', fonte: 'cursiva' }] },
      { codigo: 'ELBBBBBBBB', kits: [{ nome_1: 'Bia', nome_2: 'Caio', nome_3: '', quantidade: 2, variacao_nome: 'DTF UV Preto', fonte: 'bastao' }] },
    ]);
    const linhas = csv.replace(/^﻿/, '').trim().split('\r\n');
    expect(linhas[0]).toBe('ID,Nome_1,Nome_2,Nome_3,Variacao,Fonte');
    expect(linhas.slice(1).map((l) => l.split(',')[0])).toEqual(['ELAAAAAAAA', 'ELBBBBBBBB-1', 'ELBBBBBBBB-2']);
  });
  it('neutraliza fórmulas e escapa aspas', () => {
    expect(celulaCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(celulaCsv('Ana, Bia')).toBe('"Ana, Bia"');
  });
});

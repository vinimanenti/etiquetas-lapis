import { afterEach, describe, expect, it, vi } from 'vitest';
import { cotarFrete, interpretarCotacao, montarCorpoCotacao } from '../functions/_lib/frenet.js';
import { criarPreferencia, montarPreferencia, pagamentosDoPedido, situacaoDosPagamentos } from '../functions/_lib/mercadopago.js';
import { autenticarAviso, hmacHex, interpretarAviso, montarManifest } from '../functions/_lib/webhook.js';
import { criarSessao, verificarSessao } from '../functions/_lib/sessao.js';
import { celulaCsv, gerarCsvLapis } from '../functions/_lib/csv.js';

afterEach(() => vi.unstubAllGlobals());
const env = { ORIGEM_CEP: '17400-000', FRENET_TOKEN: 'tok', MP_ACCESS_TOKEN: 'TEST-123', SITE_URL: 'https://escolar.printlabdtf.com.br', MP_WEBHOOK_SECRET: 'segredo-mp', SESSION_SECRET: 'x'.repeat(32) };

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

describe('Mercado Pago', () => {
  const pedido = {
    codigo: 'ELABCDEFGH',
    itens: [{ variacao: 'vinil-branco', fonte: 'cursiva', nomes: ['Ana', 'Bia'], quantidade: 2 }],
    cliente: { nome: 'Maria Souza Lima', email: 'm@e.com', cpf: '52998224725', telefone: '14998123456' },
    endereco: { cep: '17400000', logradouro: 'Rua A', numero: '10', complemento: '', bairro: 'Centro', cidade: 'Garça', uf: 'SP' },
    frete: { servico: 'PAC', transportadora: 'Correios', precoCentavos: 1500 },
    subtotalCentavos: 4980, totalCentavos: 6480,
  };
  it('monta a preferência com valores do servidor e o frete como item', () => {
    const corpo = montarPreferencia(env, pedido);
    expect(corpo.external_reference).toBe('ELABCDEFGH');
    expect(corpo.items.map((i) => [i.quantity, i.unit_price])).toEqual([[2, 24.9], [1, 15]]);
    const total = corpo.items.reduce((s, i) => s + Math.round(i.unit_price * 100) * i.quantity, 0);
    expect(total).toBe(6480);
    expect(corpo.payer).toMatchObject({ name: 'Maria', surname: 'Souza Lima', identification: { type: 'CPF', number: '52998224725' } });
    expect(corpo.back_urls.success).toBe('https://escolar.printlabdtf.com.br/obrigado?pedido=ELABCDEFGH');
    expect(corpo.notification_url).toBe('https://escolar.printlabdtf.com.br/api/webhooks/mercadopago');
    expect(corpo.payment_methods.installments).toBe(4);
    expect(corpo.payment_methods.excluded_payment_types).toEqual([{ id: 'ticket' }, { id: 'atm' }]);
    expect(montarPreferencia({ ...env, SITE_URL: 'http://localhost:8788' }, pedido).notification_url).toBeUndefined();
  });
  it('cria a preferência com Bearer e exige link https', async () => {
    const fetchFalso = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'pref1', init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref1' })));
    vi.stubGlobal('fetch', fetchFalso);
    const criado = await criarPreferencia(env, montarPreferencia(env, pedido));
    expect(criado.id).toBe('pref1');
    expect(fetchFalso.mock.calls[0][1].headers.Authorization).toBe('Bearer TEST-123');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'pref2', init_point: 'javascript:alert(1)' }))));
    await expect(criarPreferencia(env, montarPreferencia(env, pedido))).rejects.toThrow();
  });
  it('busca os pagamentos pela referência e descarta os de outro pedido', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ results: [{ id: 1, external_reference: 'ELABCDEFGH' }, { id: 2, external_reference: 'ELOUTROXXX' }] }))));
    const lista = await pagamentosDoPedido(env, 'ELABCDEFGH');
    expect(lista.map((p) => p.id)).toEqual([1]);
  });
  it('só considera pago quando o valor aprovado cobre o total', () => {
    expect(situacaoDosPagamentos([{ status: 'approved', transaction_amount: 64.8, payment_type_id: 'bank_transfer' }], 6480)).toMatchObject({ situacao: 'paid', metodo: 'pix' });
    expect(situacaoDosPagamentos([{ status: 'approved', transaction_amount: 1 }], 6480).situacao).toBe('divergente');
    expect(situacaoDosPagamentos([{ status: 'rejected' }, { status: 'pending', payment_type_id: 'ticket' }], 6480)).toMatchObject({ situacao: 'pending', metodo: 'boleto' });
    expect(situacaoDosPagamentos([{ status: 'rejected' }, { status: 'cancelled' }], 6480).situacao).toBe('failed');
    expect(situacaoDosPagamentos([{ status: 'refunded', payment_type_id: 'credit_card' }], 6480).situacao).toBe('refunded');
    expect(situacaoDosPagamentos([], 6480).situacao).toBe('pending');
  });
});

describe('webhook e sessão', () => {
  const aviso = async ({ id = '123456', segredo = 'segredo-mp', ts = Math.floor(Date.now() / 1000), requisicao = 'req-1' } = {}) => {
    const v1 = await hmacHex(segredo, montarManifest({ idDado: id, idRequisicao: requisicao, ts: String(ts) }));
    return new Request(`https://x/api/webhooks/mercadopago?data.id=${id}&type=payment`, { method: 'POST', headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requisicao } });
  };
  it('monta o manifest como o Mercado Pago', () => {
    expect(montarManifest({ idDado: 'ABC123', idRequisicao: 'r', ts: '10' })).toBe('id:abc123;request-id:r;ts:10;');
    expect(montarManifest({ idDado: '', idRequisicao: 'r', ts: '10' })).toBe('request-id:r;ts:10;');
  });
  it('autentica o aviso pela assinatura secreta', async () => {
    expect(await autenticarAviso(await aviso(), env, '123456')).toBe(true);
    expect(await autenticarAviso(await aviso({ segredo: 'outro' }), env, '123456')).toBe(false);
    expect(await autenticarAviso(await aviso(), env, '999999')).toBe(false);
    expect(await autenticarAviso(await aviso({ ts: Math.floor(Date.now() / 1000) - 3600 }), env, '123456')).toBe(false);
    expect(await autenticarAviso(await aviso(), { ...env, MP_WEBHOOK_SECRET: '' }, '123456')).toBe(false);
  });
  it('lê tipo e id da query ou do corpo', () => {
    expect(interpretarAviso('https://x/h?data.id=55&type=payment', {})).toMatchObject({ tipo: 'payment', idDado: '55' });
    expect(interpretarAviso('https://x/h', { type: 'payment', data: { id: 77 } })).toMatchObject({ tipo: 'payment', idDado: '77' });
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

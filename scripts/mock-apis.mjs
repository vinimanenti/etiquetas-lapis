// Simulador local da Frenet e do Mercado Pago, para testar a loja sem chaves reais.
// Uso: npm run mock  (porta 8790) e, no .dev.vars, FRENET_API_URL / MP_API_URL apontando para cá.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';

const PORTA = Number(process.env.PORTA_MOCK || 8790);
// Lê SITE_URL e MP_WEBHOOK_SECRET do .dev.vars, para assinar os avisos igual ao Mercado Pago.
const vars = {};
try {
  for (const linha of fs.readFileSync('.dev.vars', 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) vars[m[1]] = m[2];
  }
} catch { /* sem .dev.vars */ }
const SITE = process.env.SITE_URL || vars.SITE_URL || 'http://localhost:8788';
const SEGREDO = process.env.MP_WEBHOOK_SECRET || vars.MP_WEBHOOK_SECRET || 'segredo-de-teste';

const preferencias = new Map();
const pagamentos = new Map();
let seq = 1;

const lerCorpo = (req) => new Promise((ok) => { let d = ''; req.on('data', (c) => { d += c; }); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } }); });
const enviar = (res, status, dados, tipo = 'application/json') => { res.writeHead(status, { 'Content-Type': tipo }); res.end(tipo === 'application/json' ? JSON.stringify(dados) : dados); };

async function avisarSite(pagamento) {
  const ts = String(Math.floor(Date.now() / 1000));
  const requisicao = crypto.randomUUID();
  const v1 = crypto.createHmac('sha256', SEGREDO).update(`id:${pagamento.id};request-id:${requisicao};ts:${ts};`).digest('hex');
  try {
    const r = await fetch(`${SITE}/api/webhooks/mercadopago?data.id=${pagamento.id}&type=payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requisicao },
      body: JSON.stringify({ action: 'payment.updated', type: 'payment', data: { id: String(pagamento.id) } }),
    });
    console.log(`[mock] aviso de pagamento ${pagamento.id} (${pagamento.status}) → ${r.status}`);
  } catch (e) { console.log('[mock] aviso falhou', e.message); }
}

function novoPagamento(pref, status, tipo) {
  const total = pref.items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
  const pagamento = { id: 100000 + seq++, status, external_reference: pref.external_reference, transaction_amount: Number(total.toFixed(2)), payment_type_id: tipo };
  pagamentos.set(pagamento.id, pagamento);
  return pagamento;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORTA}`);
  if (req.method === 'POST' && url.pathname === '/shipping/quote') {
    const corpo = await lerCorpo(req);
    const qtd = corpo.ShippingItemArray?.[0]?.Quantity || 1;
    return enviar(res, 200, { ShippingSevicesArray: [
      { ServiceCode: '03298', ServiceDescription: 'PAC', Carrier: 'Correios', ShippingPrice: (14.9 + qtd * 0.5).toFixed(2), DeliveryTime: '7', Error: false },
      { ServiceCode: '03220', ServiceDescription: 'SEDEX', Carrier: 'Correios', ShippingPrice: (24.9 + qtd * 0.8).toFixed(2), DeliveryTime: '3', Error: false },
      { ServiceCode: 'JAD', ServiceDescription: 'Jadlog .Package', Carrier: 'Jadlog', ShippingPrice: '0', DeliveryTime: '0', Error: true, Msg: 'indisponível' },
    ] });
  }
  if (req.method === 'POST' && url.pathname === '/checkout/preferences') {
    const corpo = await lerCorpo(req);
    const id = `pref-mock-${seq++}`;
    preferencias.set(id, corpo);
    const total = corpo.items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    console.log(`[mock] preferência ${id} (${corpo.external_reference}) R$ ${total.toFixed(2)} · ${corpo.items.length} itens`);
    return enviar(res, 201, { id, init_point: `http://localhost:${PORTA}/pagar/${id}`, sandbox_init_point: `http://localhost:${PORTA}/pagar/${id}` });
  }
  if (req.method === 'GET' && url.pathname === '/users/me') return enviar(res, 200, { id: 1, nickname: 'LOJA_TESTE', site_id: 'MLB' });
  if (req.method === 'GET' && url.pathname === '/v1/payments/search') {
    const ref = url.searchParams.get('external_reference');
    return enviar(res, 200, { results: [...pagamentos.values()].filter((p) => p.external_reference === ref).reverse() });
  }
  const consulta = url.pathname.match(/^\/v1\/payments\/(\d+)$/);
  if (req.method === 'GET' && consulta) {
    const pagamento = pagamentos.get(Number(consulta[1]));
    return pagamento ? enviar(res, 200, pagamento) : enviar(res, 404, { message: 'not found' });
  }
  const pagar = url.pathname.match(/^\/pagar\/([\w-]+)(\/(pago|recusado))?$/);
  if (pagar) {
    const pref = preferencias.get(pagar[1]);
    if (!pref) return enviar(res, 404, 'preferência não encontrada', 'text/plain; charset=utf-8');
    if (pagar[3]) {
      const aprovado = pagar[3] === 'pago';
      const pagamento = novoPagamento(pref, aprovado ? 'approved' : 'rejected', aprovado ? 'bank_transfer' : 'credit_card');
      await avisarSite(pagamento);
      const volta = new URL(aprovado ? pref.back_urls.success : pref.back_urls.failure);
      volta.searchParams.set('collection_status', pagamento.status);
      volta.searchParams.set('payment_id', String(pagamento.id));
      volta.searchParams.set('external_reference', pref.external_reference);
      res.writeHead(302, { Location: volta.toString() }); return res.end();
    }
    const total = pref.items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    return enviar(res, 200, `<!doctype html><meta charset="utf-8"><title>Mercado Pago (simulado)</title><body style="font-family:sans-serif;max-width:480px;margin:60px auto"><h1>Checkout simulado</h1><p>Pedido ${pref.external_reference} — R$ ${total.toFixed(2).replace('.', ',')}</p><ul>${pref.items.map((i) => `<li>${i.quantity}× ${i.title}</li>`).join('')}</ul><p><a href="/pagar/${pagar[1]}/pago">Simular pagamento aprovado (Pix)</a></p><p><a href="/pagar/${pagar[1]}/recusado">Simular cartão recusado</a></p></body>`, 'text/html; charset=utf-8');
  }
  enviar(res, 404, { message: 'rota não simulada' });
}).listen(PORTA, () => console.log(`[mock] Frenet + Mercado Pago simulados em http://localhost:${PORTA}`));

// Simulador local da Frenet e do Pagar.me, para testar a loja sem chaves reais.
// Uso: npm run mock  (porta 8790) e, no .dev.vars, FRENET_API_URL / PAGARME_API_URL apontando para cá.
import http from 'node:http';

const PORTA = Number(process.env.PORTA_MOCK || 8790);
const SITE = process.env.SITE_URL || 'http://localhost:8788';
const WEBHOOK = { user: process.env.WEBHOOK_USER || 'pagarme', pass: process.env.WEBHOOK_PASS || 'troque-por-uma-senha-longa' };
const pedidos = new Map();
let seq = 1;

const lerCorpo = (req) => new Promise((ok) => { let d = ''; req.on('data', (c) => { d += c; }); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } }); });
const enviar = (res, status, dados, tipo = 'application/json') => { res.writeHead(status, { 'Content-Type': tipo }); res.end(tipo === 'application/json' ? JSON.stringify(dados) : dados); };

async function avisarSite(pedido, tipo) {
  const corpo = { id: `hook_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, type: tipo, data: { id: pedido.id, code: pedido.code, status: pedido.status } };
  try {
    const r = await fetch(`${SITE}/api/webhooks/pagarme`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(`${WEBHOOK.user}:${WEBHOOK.pass}`).toString('base64') }, body: JSON.stringify(corpo) });
    console.log(`[mock] webhook ${tipo} → ${r.status}`);
  } catch (e) { console.log('[mock] webhook falhou', e.message); }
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
  if (req.method === 'POST' && url.pathname === '/core/v5/orders') {
    const corpo = await lerCorpo(req);
    const id = `or_mock${String(seq++).padStart(6, '0')}`;
    const total = corpo.payments?.[0]?.amount || 0;
    const pedido = { id, code: corpo.code, amount: total, status: 'pending', charges: [], success: corpo.payments?.[0]?.checkout?.success_url };
    pedidos.set(id, pedido);
    console.log(`[mock] pedido ${id} (${corpo.code}) R$ ${(total / 100).toFixed(2)} · frete ${corpo.shipping?.amount}`);
    return enviar(res, 200, { ...pedido, checkouts: [{ id: `chk_${id}`, payment_url: `http://localhost:${PORTA}/pagar/${id}` }] });
  }
  const consulta = url.pathname.match(/^\/core\/v5\/orders\/([\w-]+)$/);
  if (req.method === 'GET' && consulta) {
    const pedido = pedidos.get(consulta[1]);
    return pedido ? enviar(res, 200, pedido) : enviar(res, 404, { message: 'not found' });
  }
  const pagar = url.pathname.match(/^\/pagar\/([\w-]+)(\/(pago|falhou))?$/);
  if (pagar) {
    const pedido = pedidos.get(pagar[1]);
    if (!pedido) return enviar(res, 404, 'pedido não encontrado', 'text/plain; charset=utf-8');
    if (pagar[3] === 'pago') {
      pedido.status = 'paid';
      pedido.charges = [{ id: `ch_${pedido.id}`, status: 'paid', amount: pedido.amount, paid_amount: pedido.amount, payment_method: 'pix' }];
      await avisarSite(pedido, 'order.paid');
      res.writeHead(302, { Location: pedido.success }); return res.end();
    }
    if (pagar[3] === 'falhou') {
      pedido.status = 'failed';
      pedido.charges = [{ id: `ch_${pedido.id}`, status: 'failed', amount: pedido.amount, payment_method: 'credit_card' }];
      await avisarSite(pedido, 'order.payment_failed');
      res.writeHead(302, { Location: pedido.success }); return res.end();
    }
    return enviar(res, 200, `<!doctype html><meta charset="utf-8"><title>Pagar.me (simulado)</title><body style="font-family:sans-serif;max-width:480px;margin:60px auto"><h1>Checkout simulado</h1><p>Pedido ${pedido.code} — R$ ${(pedido.amount / 100).toFixed(2).replace('.', ',')}</p><p><a href="/pagar/${pedido.id}/pago">Simular pagamento aprovado (Pix)</a></p><p><a href="/pagar/${pedido.id}/falhou">Simular cartão recusado</a></p></body>`, 'text/html; charset=utf-8');
  }
  enviar(res, 404, { message: 'rota não simulada' });
}).listen(PORTA, () => console.log(`[mock] Frenet + Pagar.me simulados em http://localhost:${PORTA}`));

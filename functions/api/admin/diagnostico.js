// GET /api/admin/diagnostico — confere a configuração sem mostrar nenhum segredo:
// quais chaves estão cadastradas e se a Frenet e o Mercado Pago respondem com elas.
import { json } from '../../_lib/http.js';
import { cotarFrete, pacoteDoEnv } from '../../_lib/frenet.js';
import { fetchComPrazo } from '../../_lib/http.js';
import { MP_URL_PADRAO } from '../../_lib/mercadopago.js';

function tipoDoToken(token) {
  if (!token) return 'não cadastrado';
  if (token.startsWith('TEST-')) return 'teste (TEST-…)';
  // O Mercado Pago usa APP_USR- tanto nas credenciais de teste quanto nas de produção.
  if (token.startsWith('APP_USR-')) return 'APP_USR-… (teste ou produção: confira no painel do Mercado Pago qual você copiou)';
  return 'formato desconhecido';
}

async function testarMercadoPago(env) {
  if (!env.MP_ACCESS_TOKEN) return { ok: false, mensagem: 'MP_ACCESS_TOKEN não cadastrado.' };
  try {
    const base = (env.MP_API_URL || MP_URL_PADRAO).replace(/\/+$/, '');
    const r = await fetchComPrazo(`${base}/users/me`, { headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}` } }, 10000);
    if (r.status === 401 || r.status === 403) return { ok: false, mensagem: `O Mercado Pago recusou o token (HTTP ${r.status}). Confira se copiou o Access Token inteiro.` };
    if (!r.ok) return { ok: false, mensagem: `O Mercado Pago respondeu HTTP ${r.status}.` };
    const dados = await r.json().catch(() => ({}));
    return { ok: true, mensagem: `Token aceito${dados.site_id ? ` (conta ${dados.site_id})` : ''}.`, conta: dados.nickname || null };
  } catch (falha) {
    return { ok: false, mensagem: `Não foi possível falar com o Mercado Pago: ${falha?.message}` };
  }
}

async function testarFrenet(env) {
  if (!env.FRENET_TOKEN) return { ok: false, mensagem: 'FRENET_TOKEN não cadastrado.' };
  try {
    const opcoes = await cotarFrete(env, { cepDestino: '01001000', subtotalCentavos: 2490, quantidade: 1 });
    return { ok: true, mensagem: `Cotação para São Paulo/SP: ${opcoes.map((o) => `${o.servico} R$ ${(o.precoCentavos / 100).toFixed(2).replace('.', ',')}`).join(' · ')}` };
  } catch (falha) {
    return { ok: false, mensagem: falha?.message || 'Falha na cotação.' };
  }
}

export async function onRequestGet({ env }) {
  const [mercadoPago, frenet] = await Promise.all([testarMercadoPago(env), testarFrenet(env)]);
  let banco = { ok: false, mensagem: 'Banco D1 (DB) não ligado ao projeto.' };
  if (env.DB) {
    try { await env.DB.prepare('SELECT COUNT(*) AS n FROM pedidos').first(); banco = { ok: true, mensagem: 'Banco D1 ligado e com as tabelas.' }; }
    catch (falha) { banco = { ok: false, mensagem: `Banco ligado, mas sem as tabelas: ${falha?.message}` }; }
  }
  return json({
    configuracao: {
      SITE_URL: env.SITE_URL || 'não definido',
      ORIGEM_CEP: env.ORIGEM_CEP || 'não definido',
      pacote: pacoteDoEnv(env),
      MP_ACCESS_TOKEN: tipoDoToken(env.MP_ACCESS_TOKEN),
      MP_WEBHOOK_SECRET: env.MP_WEBHOOK_SECRET ? 'cadastrado' : 'não cadastrado',
      FRENET_TOKEN: env.FRENET_TOKEN ? 'cadastrado' : 'não cadastrado',
      SESSION_SECRET: env.SESSION_SECRET && env.SESSION_SECRET.length >= 16 ? 'cadastrado' : 'faltando ou curto',
    },
    testes: { banco, mercadoPago, frenet },
  });
}

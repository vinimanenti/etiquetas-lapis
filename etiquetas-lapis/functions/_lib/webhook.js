// Verificação das notificações (webhooks) do Mercado Pago.
// O Mercado Pago assina cada aviso com a "assinatura secreta" da aplicação (env MP_WEBHOOK_SECRET):
//   x-signature: ts=<segundos>,v1=<hmac sha256 hex>
//   manifest:    id:<data.id>;request-id:<x-request-id>;ts:<ts>;
import { compararSeguro } from './sessao.js';

const codificador = new TextEncoder();
export const TOLERANCIA_S = 15 * 60; // descarta avisos com carimbo de tempo muito antigo

async function hmacHex(segredo, mensagem) {
  const chave = await crypto.subtle.importKey('raw', codificador.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const assinatura = new Uint8Array(await crypto.subtle.sign('HMAC', chave, codificador.encode(mensagem)));
  return [...assinatura].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Monta o texto assinado, omitindo as partes ausentes (como manda a documentação). */
export function montarManifest({ idDado, idRequisicao, ts }) {
  let manifest = '';
  if (idDado) manifest += `id:${/^[a-z0-9]+$/i.test(idDado) ? idDado.toLowerCase() : idDado};`;
  if (idRequisicao) manifest += `request-id:${idRequisicao};`;
  if (ts) manifest += `ts:${ts};`;
  return manifest;
}

/** Extrai tipo e id do recurso da query (?type=payment&data.id=123) ou do corpo. */
export function interpretarAviso(url, corpo) {
  const busca = new URL(url).searchParams;
  const tipo = busca.get('type') || busca.get('topic') || (typeof corpo?.type === 'string' ? corpo.type : '');
  const idQuery = busca.get('data.id') || busca.get('id');
  const idCorpo = corpo?.data && (typeof corpo.data.id === 'string' || typeof corpo.data.id === 'number') ? String(corpo.data.id) : '';
  const idDado = (idQuery || idCorpo || '').trim();
  return { tipo, idDado, idDaQuery: Boolean(idQuery) };
}

/** Confere a assinatura do aviso em tempo constante. */
export async function autenticarAviso(request, env, idDado, agoraMs = Date.now()) {
  const segredo = env.MP_WEBHOOK_SECRET;
  if (!segredo) return false; // sem assinatura configurada, nenhum aviso entra
  const cabecalho = request.headers.get('x-signature') || '';
  const partes = Object.fromEntries(cabecalho.split(',').map((p) => p.trim().split('=')).filter((p) => p.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
  if (!/^\d{1,13}$/.test(partes.ts || '') || !/^[a-f0-9]{64}$/i.test(partes.v1 || '')) return false;
  const ts = Number(partes.ts);
  const segundos = ts > 1e11 ? Math.floor(ts / 1000) : ts; // aceita ts em segundos ou milissegundos
  if (Math.abs(Math.floor(agoraMs / 1000) - segundos) > TOLERANCIA_S) return false;
  const manifest = montarManifest({ idDado, idRequisicao: request.headers.get('x-request-id') || '', ts: partes.ts });
  return compararSeguro(partes.v1.toLowerCase(), await hmacHex(segredo, manifest), segredo);
}

export { hmacHex };

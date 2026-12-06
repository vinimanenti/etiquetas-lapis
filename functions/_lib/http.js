// Utilitários HTTP das Functions (runtime Workers — sem APIs do Node).

export function json(dados, status = 200, cabecalhos = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cabecalhos },
  });
}

export function erro(mensagem, status = 400, extra = {}) {
  return json({ erro: mensagem, ...extra }, status);
}

/** Lê JSON do corpo com limite de tamanho. Retorna null se inválido ou grande demais. */
export async function lerJson(request, maxBytes = 32 * 1024) {
  const tipo = request.headers.get('Content-Type') || '';
  if (!tipo.toLowerCase().includes('application/json')) return null;
  const declarado = Number(request.headers.get('Content-Length') || 0);
  if (declarado > maxBytes) return null;
  let texto;
  try { texto = await request.text(); } catch { return null; }
  if (texto.length > maxBytes) return null;
  try {
    const dados = JSON.parse(texto);
    return dados && typeof dados === 'object' ? dados : null;
  } catch {
    return null;
  }
}

export function ipDoCliente(request) {
  return request.headers.get('CF-Connecting-IP') || (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() || 'desconhecido';
}

/** Origem pública do site (env SITE_URL ou, na falta, a origem da própria requisição). */
export function origemDoSite(request, env) {
  const configurada = (env.SITE_URL || '').trim().replace(/\/+$/, '');
  return configurada || new URL(request.url).origin;
}

/** fetch com tempo limite. */
export function fetchComPrazo(url, opcoes = {}, prazoMs = 10000) {
  return fetch(url, { ...opcoes, signal: AbortSignal.timeout(prazoMs) });
}

/** Número inteiro positivo vindo de env, com padrão. */
export function numeroEnv(valor, padrao) {
  const numero = Number(String(valor ?? '').replace(',', '.'));
  return Number.isFinite(numero) && numero > 0 ? numero : padrao;
}

// Sessão do painel /admin: cookie assinado com HMAC-SHA256 (Web Crypto).
// Formato do token: "<expira_em_segundos>.<assinatura_base64url>".

export const NOME_COOKIE = 'el_admin';
export const DURACAO_SESSAO_S = 12 * 60 * 60;

const codificador = new TextEncoder();

function base64url(bytes) {
  let binario = '';
  for (const b of new Uint8Array(bytes)) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(segredo, mensagem) {
  const chave = await crypto.subtle.importKey('raw', codificador.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', chave, codificador.encode(mensagem));
}

/**
 * Comparação em tempo constante: compara os HMACs dos dois valores,
 * de modo que nem o tamanho nem o conteúdo vazem pelo tempo de resposta.
 */
export async function compararSeguro(a, b, segredo = 'comparacao') {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const [ha, hb] = await Promise.all([hmac(segredo, a), hmac(segredo, b)]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diferenca = 0;
  for (let i = 0; i < va.length; i++) diferenca |= va[i] ^ vb[i];
  return diferenca === 0;
}

export async function criarSessao(segredo, agoraMs = Date.now(), duracaoS = DURACAO_SESSAO_S) {
  if (!segredo || segredo.length < 16) throw new Error('SESSION_SECRET ausente ou curto demais.');
  const expira = Math.floor(agoraMs / 1000) + duracaoS;
  const assinatura = base64url(await hmac(segredo, `admin.${expira}`));
  return `${expira}.${assinatura}`;
}

export async function verificarSessao(segredo, token, agoraMs = Date.now()) {
  if (!segredo || segredo.length < 16 || typeof token !== 'string') return false;
  const partes = token.split('.');
  if (partes.length !== 2 || !/^\d{1,12}$/.test(partes[0])) return false;
  const expira = Number(partes[0]);
  if (expira <= Math.floor(agoraMs / 1000)) return false;
  const esperada = base64url(await hmac(segredo, `admin.${expira}`));
  return compararSeguro(partes[1], esperada, segredo);
}

export function lerCookie(request, nome) {
  const cabecalho = request.headers.get('Cookie') || '';
  for (const parte of cabecalho.split(';')) {
    const indice = parte.indexOf('=');
    if (indice > 0 && parte.slice(0, indice).trim() === nome) return parte.slice(indice + 1).trim();
  }
  return null;
}

export function cookieDeSessao(token, duracaoS = DURACAO_SESSAO_S) {
  return `${NOME_COOKIE}=${token}; Path=/; Max-Age=${duracaoS}; HttpOnly; Secure; SameSite=Strict`;
}

export function cookieDeSaida() {
  return `${NOME_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
}

export async function sessaoValida(request, env) {
  return verificarSessao(env.SESSION_SECRET, lerCookie(request, NOME_COOKIE));
}

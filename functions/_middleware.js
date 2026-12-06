// Middleware global: rate limit e proteção de origem nas rotas /api, cabeçalhos de segurança em tudo.
import { limitar, regraPara } from './_lib/limite.js';
import { erro, ipDoCliente } from './_lib/http.js';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://down-br.img.susercontent.com",
  "font-src 'self'",
  "connect-src 'self' https://viacep.com.br",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const ehApi = url.pathname.startsWith('/api/');

  if (ehApi) {
    // Só o próprio site chama a API: requisições que alteram dados vindas de outra origem são recusadas.
    // (O webhook do Mercado Pago não manda Origin e é autenticado à parte.)
    const metodoSeguro = request.method === 'GET' || request.method === 'HEAD';
    const origem = request.headers.get('Origin');
    if (!metodoSeguro && origem && origem !== url.origin && !url.pathname.startsWith('/api/webhooks/')) {
      return erro('Origem não permitida.', 403);
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { Allow: 'GET, POST' } });

    const regra = regraPara(request.method, url.pathname);
    const limite = await limitar(env, `${regra.grupo}:${ipDoCliente(request)}`, regra.limite, regra.janela);
    if (!limite.permitido) {
      const resposta = erro('Muitas tentativas seguidas. Aguarde um pouco e tente de novo.', 429);
      resposta.headers.set('Retry-After', String(limite.reiniciaEm || regra.janela));
      return resposta;
    }
  }

  const resposta = await next();
  const cabecalhos = new Headers(resposta.headers);
  cabecalhos.set('X-Content-Type-Options', 'nosniff');
  cabecalhos.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  cabecalhos.set('X-Frame-Options', 'DENY');
  cabecalhos.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (url.protocol === 'https:') cabecalhos.set('Strict-Transport-Security', 'max-age=31536000');
  if ((cabecalhos.get('Content-Type') || '').includes('text/html')) cabecalhos.set('Content-Security-Policy', CSP);
  if (url.pathname.startsWith('/admin')) cabecalhos.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(resposta.body, { status: resposta.status, statusText: resposta.statusText, headers: cabecalhos });
}

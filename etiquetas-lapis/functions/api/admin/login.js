// POST /api/admin/login — { senha } → cookie de sessão.
import { erro, json, lerJson } from '../../_lib/http.js';
import { compararSeguro, cookieDeSessao, criarSessao } from '../../_lib/sessao.js';

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 8 || !env.SESSION_SECRET || env.SESSION_SECRET.length < 16) {
    return erro('Painel não configurado (ADMIN_PASSWORD e SESSION_SECRET).', 500);
  }
  const corpo = await lerJson(request, 2048);
  const senha = typeof corpo?.senha === 'string' ? corpo.senha : '';
  if (!(await compararSeguro(senha, env.ADMIN_PASSWORD, env.SESSION_SECRET))) return erro('Senha incorreta.', 401);
  const token = await criarSessao(env.SESSION_SECRET);
  return json({ ok: true }, 200, { 'Set-Cookie': cookieDeSessao(token) });
}

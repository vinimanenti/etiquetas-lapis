// POST /api/admin/sair — apaga o cookie de sessão.
import { json } from '../../_lib/http.js';
import { cookieDeSaida } from '../../_lib/sessao.js';

export const onRequestPost = () => json({ ok: true }, 200, { 'Set-Cookie': cookieDeSaida() });

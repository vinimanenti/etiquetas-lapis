// GET /api/admin/sessao — o middleware já barrou quem não tem sessão.
import { json } from '../../_lib/http.js';

export const onRequestGet = () => json({ ok: true });

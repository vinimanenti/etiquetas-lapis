// GET /api/admin/pedidos?status= — lista para o painel + contagem por status.
import { json } from '../../_lib/http.js';
import { ROTULOS_STATUS, STATUS, contarPorStatus, listarPedidos } from '../../_lib/pedidos.js';

export async function onRequestGet({ request, env }) {
  const status = new URL(request.url).searchParams.get('status');
  const [pedidos, contagem] = await Promise.all([
    listarPedidos(env.DB, { status: STATUS.includes(status) ? status : null }),
    contarPorStatus(env.DB),
  ]);
  return json({ pedidos, contagem, rotulos: ROTULOS_STATUS });
}

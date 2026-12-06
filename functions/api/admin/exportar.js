// GET /api/admin/exportar?status=pago  ou  ?codigos=EL...,EL...
// CSV no formato da aba "Lápis" do Sticker Studio (ID, Nome_1, Nome_2, Nome_3).
import { codigoValido } from '../../_lib/codigo.js';
import { gerarCsvLapis } from '../../_lib/csv.js';
import { erro } from '../../_lib/http.js';
import { STATUS, pedidosParaExportar } from '../../_lib/pedidos.js';

export async function onRequestGet({ request, env }) {
  const busca = new URL(request.url).searchParams;
  const codigos = (busca.get('codigos') || '').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
  if (codigos.length > 200 || codigos.some((c) => !codigoValido(c))) return erro('Lista de pedidos inválida.');
  const status = busca.get('status') || 'pago';
  if (!codigos.length && !STATUS.includes(status)) return erro('Status inválido.');
  const pedidos = await pedidosParaExportar(env.DB, codigos.length ? { codigos } : { status });
  const data = new Date().toISOString().slice(0, 10);
  return new Response(gerarCsvLapis(pedidos), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="lapis-${codigos.length ? 'selecionados' : status}-${data}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

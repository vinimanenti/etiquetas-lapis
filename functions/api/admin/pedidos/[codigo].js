// GET  /api/admin/pedidos/:codigo — pedido completo com os kits.
// POST /api/admin/pedidos/:codigo — { acao: 'producao' | 'enviado' | 'sincronizar', rastreio? }
import { codigoValido } from '../../../_lib/codigo.js';
import { erro, json, lerJson } from '../../../_lib/http.js';
import { ROTULOS_STATUS, buscarPorCodigo, kitsDoPedido, marcarEmProducao, marcarEnviado, sincronizarComPagamento } from '../../../_lib/pedidos.js';

async function carregar(env, params) {
  const codigo = String(params.codigo || '').toUpperCase();
  if (!codigoValido(codigo)) return null;
  return buscarPorCodigo(env.DB, codigo);
}

async function detalhe(env, pedido) {
  return { pedido: { ...pedido, rotulo: ROTULOS_STATUS[pedido.status] }, kits: await kitsDoPedido(env.DB, pedido.id) };
}

export async function onRequestGet({ params, env }) {
  const pedido = await carregar(env, params);
  if (!pedido) return erro('Pedido não encontrado.', 404);
  return json(await detalhe(env, pedido));
}

export async function onRequestPost({ params, env, request }) {
  const pedido = await carregar(env, params);
  if (!pedido) return erro('Pedido não encontrado.', 404);
  const corpo = await lerJson(request, 2048);
  const acao = corpo?.acao;

  if (acao === 'producao') {
    if (!(await marcarEmProducao(env.DB, pedido.codigo))) return erro('Só pedidos pagos podem ir para produção.', 409);
  } else if (acao === 'enviado') {
    const rastreio = typeof corpo.rastreio === 'string' ? corpo.rastreio.trim().toUpperCase() : '';
    if (!/^[A-Z0-9-]{4,40}$/.test(rastreio)) return erro('Informe um código de rastreio válido.');
    if (!(await marcarEnviado(env.DB, pedido.codigo, rastreio))) return erro('Só pedidos pagos ou em produção podem ser marcados como enviados.', 409);
  } else if (acao === 'sincronizar') {
    try { await sincronizarComPagamento(env, pedido); } catch (falha) { return erro(`Não foi possível consultar o Mercado Pago: ${falha?.message}`, 502); }
  } else {
    return erro('Ação inválida.');
  }
  return json(await detalhe(env, await buscarPorCodigo(env.DB, pedido.codigo)));
}

// POST /api/webhooks/mercadopago — avisos de pagamento do Mercado Pago.
// O aviso só serve para achar o pedido; a situação real é sempre reconsultada na API.
import { erro, json, lerJson } from '../../_lib/http.js';
import { obterPagamento } from '../../_lib/mercadopago.js';
import { buscarPorCodigo, sincronizarComPagamento } from '../../_lib/pedidos.js';
import { codigoValido } from '../../_lib/codigo.js';
import { autenticarAviso, interpretarAviso } from '../../_lib/webhook.js';

export async function onRequestPost({ request, env }) {
  const corpo = (await lerJson(request, 64 * 1024)) || {};
  const { tipo, idDado } = interpretarAviso(request.url, corpo);
  if (!(await autenticarAviso(request, env, idDado))) return erro('Não autorizado.', 401);
  if (tipo !== 'payment' || !/^\d{1,20}$/.test(idDado)) return json({ ok: true, ignorado: tipo || 'sem tipo' });

  try {
    const pagamento = await obterPagamento(env, idDado);
    const codigo = String(pagamento.external_reference || '');
    if (!codigoValido(codigo)) return json({ ok: true, ignorado: 'pagamento de outra origem' });
    const pedido = await buscarPorCodigo(env.DB, codigo);
    if (!pedido) return json({ ok: true, ignorado: 'pedido desconhecido' });
    const resultado = await sincronizarComPagamento(env, pedido);
    return json({ ok: true, situacao: resultado.situacao });
  } catch (falha) {
    console.error('webhook:', falha?.message);
    // 500 faz o Mercado Pago reenviar o aviso mais tarde.
    return erro('Falha ao processar. Reenvie.', 500);
  }
}

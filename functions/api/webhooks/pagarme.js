// POST /api/webhooks/pagarme — avisos do Pagar.me.
// O corpo só serve para achar o pedido; a situação real é sempre reconsultada na API.
import { erro, json, lerJson } from '../../_lib/http.js';
import { buscarPorPagarmeId, sincronizarComPagarme } from '../../_lib/pedidos.js';
import { EVENTOS_ACEITOS, autenticarWebhook, interpretarEvento } from '../../_lib/webhook.js';

export async function onRequestPost({ request, env }) {
  if (!(await autenticarWebhook(request, env))) return erro('Não autorizado.', 401);
  const corpo = await lerJson(request, 512 * 1024);
  const evento = interpretarEvento(corpo);
  if (!evento) return json({ ok: true, ignorado: 'evento sem pedido' });
  if (!EVENTOS_ACEITOS.includes(evento.tipo)) return json({ ok: true, ignorado: evento.tipo });

  const jaProcessado = await env.DB.prepare('SELECT 1 FROM webhook_eventos WHERE id = ?1').bind(evento.idEvento).first();
  if (jaProcessado) return json({ ok: true, repetido: true });

  const pedido = await buscarPorPagarmeId(env.DB, evento.idPedido);
  if (!pedido) return json({ ok: true, ignorado: 'pedido desconhecido' });

  try {
    const resultado = await sincronizarComPagarme(env, pedido);
    // Só registra o evento depois de processar: se algo falhar, o Pagar.me reenvia e tentamos de novo.
    await env.DB.prepare('INSERT OR IGNORE INTO webhook_eventos (id, tipo, pedido_codigo, recebido_em) VALUES (?1, ?2, ?3, ?4)')
      .bind(evento.idEvento, evento.tipo, pedido.codigo, new Date().toISOString()).run();
    return json({ ok: true, situacao: resultado.situacao });
  } catch (falha) {
    console.error('webhook:', falha?.message);
    return erro('Falha ao processar. Reenvie.', 500);
  }
}

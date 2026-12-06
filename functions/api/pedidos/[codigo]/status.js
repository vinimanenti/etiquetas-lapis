// GET /api/pedidos/:codigo/status — situação pública do pedido (sem endereço nem documento).
// Enquanto aguarda pagamento, reconsulta o Mercado Pago (no máximo a cada 15 s por pedido).
import { codigoValido } from '../../../_lib/codigo.js';
import { erro, json } from '../../../_lib/http.js';
import { ROTULOS_STATUS, buscarPorCodigo, kitsDoPedido, sincronizarComPagamento } from '../../../_lib/pedidos.js';

const INTERVALO_MS = 15000;

export async function onRequestGet({ params, env }) {
  const codigo = String(params.codigo || '').toUpperCase();
  if (!codigoValido(codigo) || !env.DB) return erro('Pedido não encontrado.', 404);
  let pedido = await buscarPorCodigo(env.DB, codigo);
  if (!pedido) return erro('Pedido não encontrado.', 404);

  const ultima = pedido.verificado_em ? Date.parse(pedido.verificado_em) : 0;
  if (['aguardando_pagamento', 'pagamento_falhou'].includes(pedido.status) && pedido.pagamento_ref && Date.now() - ultima > INTERVALO_MS) {
    try {
      const { mudou } = await sincronizarComPagamento(env, pedido);
      if (mudou) pedido = await buscarPorCodigo(env.DB, codigo);
    } catch (falha) {
      console.error('status: sincronizar', falha?.message);
    }
  }

  const kits = await kitsDoPedido(env.DB, pedido.id);
  return json({
    codigo: pedido.codigo,
    status: pedido.status,
    rotulo: ROTULOS_STATUS[pedido.status] || pedido.status,
    primeiroNome: String(pedido.cliente_nome).split(' ')[0],
    totalCentavos: pedido.total_centavos,
    freteCentavos: pedido.frete_centavos,
    freteServico: pedido.frete_servico,
    prazoDias: pedido.frete_prazo_dias,
    rastreio: pedido.rastreio || null,
    // Link do pagamento só enquanto ele ainda pode ser pago.
    urlCheckout: ['aguardando_pagamento', 'pagamento_falhou'].includes(pedido.status) ? pedido.checkout_url : null,
    criadoEm: pedido.criado_em,
    pagoEm: pedido.pago_em,
    enviadoEm: pedido.enviado_em,
    kits: kits.map((kit) => ({
      variacao: kit.variacao_nome,
      fonte: kit.fonte,
      quantidade: kit.quantidade,
      nomes: [kit.nome_1, kit.nome_2, kit.nome_3].filter(Boolean),
    })),
  });
}

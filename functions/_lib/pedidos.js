// Acesso ao D1 e regras de transição de status dos pedidos.
import { buscarVariacao } from './catalog.js';
import { gerarCodigo } from './codigo.js';
import { obterPedido, situacaoDoPagamento } from './pagarme.js';

export const STATUS = ['aguardando_pagamento', 'pago', 'em_producao', 'enviado', 'pagamento_falhou', 'cancelado', 'reembolsado'];

export const ROTULOS_STATUS = {
  aguardando_pagamento: 'Aguardando pagamento',
  pago: 'Pago',
  em_producao: 'Em produção',
  enviado: 'Enviado',
  pagamento_falhou: 'Pagamento não aprovado',
  cancelado: 'Cancelado',
  reembolsado: 'Reembolsado',
};

const agoraIso = () => new Date().toISOString();

/** Grava o pedido e seus kits numa única transação (batch do D1). Devolve o código gerado. */
export async function gravarPedido(db, { itens, cliente, endereco, frete, subtotalCentavos, totalCentavos }) {
  const agora = agoraIso();
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const codigo = gerarCodigo();
    const comandos = [
      db.prepare(
        `INSERT INTO pedidos (codigo, cliente_nome, cliente_email, cliente_cpf, cliente_telefone,
           cep, logradouro, numero, complemento, bairro, cidade, uf,
           frete_codigo, frete_servico, frete_transportadora, frete_centavos, frete_prazo_dias,
           subtotal_centavos, total_centavos, criado_em, atualizado_em)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?20)`
      ).bind(
        codigo, cliente.nome, cliente.email, cliente.cpf, cliente.telefone,
        endereco.cep, endereco.logradouro, endereco.numero, endereco.complemento || '', endereco.bairro, endereco.cidade, endereco.uf,
        frete.codigo, frete.servico, frete.transportadora || '', frete.precoCentavos, frete.prazoTotalDias,
        subtotalCentavos, totalCentavos, agora
      ),
      ...itens.map((item, indice) => {
        const variacao = buscarVariacao(item.variacao);
        return db.prepare(
          `INSERT INTO pedido_kits (pedido_id, posicao, variacao, variacao_nome, fonte, nome_1, nome_2, nome_3, quantidade, preco_centavos)
           VALUES ((SELECT id FROM pedidos WHERE codigo = ?1), ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
        ).bind(codigo, indice + 1, variacao.id, variacao.nome, item.fonte, item.nomes[0], item.nomes[1] || '', item.nomes[2] || '', item.quantidade, variacao.precoCentavos);
      }),
    ];
    try {
      await db.batch(comandos);
      return codigo;
    } catch (falha) {
      // Colisão de código (raríssima): tenta outro. Qualquer outro erro sobe.
      if (!/UNIQUE/i.test(String(falha?.message))) throw falha;
    }
  }
  throw new Error('Não foi possível gerar um código de pedido único.');
}

export async function vincularPagarme(db, codigo, { id, urlCheckout }) {
  await db.prepare('UPDATE pedidos SET pagarme_order_id = ?2, pagarme_checkout_url = ?3, atualizado_em = ?4 WHERE codigo = ?1')
    .bind(codigo, id, urlCheckout, agoraIso()).run();
}

export async function marcarFalhaNaCriacao(db, codigo) {
  await db.prepare(`UPDATE pedidos SET status = 'cancelado', pagamento_status = 'failed', atualizado_em = ?2 WHERE codigo = ?1 AND status = 'aguardando_pagamento'`)
    .bind(codigo, agoraIso()).run();
}

export function buscarPorCodigo(db, codigo) {
  return db.prepare('SELECT * FROM pedidos WHERE codigo = ?1').bind(codigo).first();
}

export function buscarPorPagarmeId(db, id) {
  return db.prepare('SELECT * FROM pedidos WHERE pagarme_order_id = ?1').bind(id).first();
}

export async function kitsDoPedido(db, pedidoId) {
  const { results } = await db.prepare('SELECT * FROM pedido_kits WHERE pedido_id = ?1 ORDER BY posicao').bind(pedidoId).all();
  return results || [];
}

/**
 * Aplica no banco a situação apurada na API do Pagar.me.
 * Cada UPDATE só vale a partir dos status permitidos, então repetir o mesmo evento não muda nada (idempotente).
 * Devolve true se alguma linha mudou.
 */
export async function aplicarSituacao(db, pedido, { situacao, metodo }) {
  const agora = agoraIso();
  const exec = async (sql, ...valores) => {
    const resultado = await db.prepare(sql).bind(...valores).run();
    return (resultado?.meta?.changes ?? 0) > 0;
  };
  switch (situacao) {
    case 'paid':
      return exec(
        `UPDATE pedidos SET status = 'pago', pagamento_status = 'paid', pagamento_metodo = COALESCE(?3, pagamento_metodo),
           pago_em = ?2, atualizado_em = ?2, verificado_em = ?2
         WHERE id = ?1 AND status IN ('aguardando_pagamento', 'pagamento_falhou')`, pedido.id, agora, metodo);
    case 'failed':
      return exec(
        `UPDATE pedidos SET status = 'pagamento_falhou', pagamento_status = 'failed', atualizado_em = ?2, verificado_em = ?2
         WHERE id = ?1 AND status = 'aguardando_pagamento'`, pedido.id, agora);
    case 'canceled':
      // Depois de produzido/enviado só registramos a situação do pagamento; o status operacional fica para o admin decidir.
      return exec(
        `UPDATE pedidos SET status = CASE WHEN status IN ('aguardando_pagamento', 'pagamento_falhou', 'pago') THEN 'cancelado' ELSE status END,
           pagamento_status = 'canceled', atualizado_em = ?2, verificado_em = ?2
         WHERE id = ?1 AND pagamento_status <> 'canceled' AND status <> 'reembolsado'`, pedido.id, agora);
    case 'refunded':
      return exec(
        `UPDATE pedidos SET status = 'reembolsado', pagamento_status = 'refunded', atualizado_em = ?2, verificado_em = ?2
         WHERE id = ?1 AND status <> 'reembolsado'`, pedido.id, agora);
    case 'divergente':
      return exec(
        `UPDATE pedidos SET pagamento_status = 'divergente', atualizado_em = ?2, verificado_em = ?2
         WHERE id = ?1 AND status IN ('aguardando_pagamento', 'pagamento_falhou') AND pagamento_status <> 'divergente'`, pedido.id, agora);
    default:
      await exec('UPDATE pedidos SET verificado_em = ?2 WHERE id = ?1', pedido.id, agora);
      return false;
  }
}

/**
 * Reconsulta o pedido NA API do Pagar.me e atualiza o banco.
 * É o único caminho que marca um pedido como pago — o corpo do webhook nunca é usado para isso.
 */
export async function sincronizarComPagarme(env, pedido) {
  if (!pedido?.pagarme_order_id) return { situacao: 'pending', mudou: false };
  const remoto = await obterPedido(env, pedido.pagarme_order_id);
  // O pedido devolvido precisa ser exatamente o nosso.
  if (String(remoto.id) !== String(pedido.pagarme_order_id) || (remoto.code && remoto.code !== pedido.codigo)) {
    throw new Error('Pedido do Pagar.me não corresponde ao pedido da loja.');
  }
  const resultado = situacaoDoPagamento(remoto, pedido.total_centavos);
  const mudou = await aplicarSituacao(env.DB, pedido, resultado);
  return { ...resultado, mudou };
}

/** Lista para o painel, com filtro opcional de status. */
export async function listarPedidos(db, { status = null, limite = 200 } = {}) {
  const filtro = status && STATUS.includes(status) ? 'WHERE p.status = ?1' : '';
  const sql = `SELECT p.codigo, p.status, p.pagamento_status, p.pagamento_metodo, p.cliente_nome, p.cidade, p.uf,
      p.total_centavos, p.frete_servico, p.rastreio, p.criado_em, p.pago_em,
      (SELECT COALESCE(SUM(k.quantidade), 0) FROM pedido_kits k WHERE k.pedido_id = p.id) AS kits
    FROM pedidos p ${filtro} ORDER BY p.id DESC LIMIT ${Number(limite) | 0}`;
  const consulta = filtro ? db.prepare(sql).bind(status) : db.prepare(sql);
  const { results } = await consulta.all();
  return results || [];
}

export async function contarPorStatus(db) {
  const { results } = await db.prepare('SELECT status, COUNT(*) AS total FROM pedidos GROUP BY status').all();
  const contagem = Object.fromEntries(STATUS.map((s) => [s, 0]));
  for (const linha of results || []) contagem[linha.status] = linha.total;
  return contagem;
}

/** Pedidos + kits para exportação (por status ou por lista de códigos). */
export async function pedidosParaExportar(db, { status = null, codigos = null } = {}) {
  let pedidos;
  if (codigos?.length) {
    const marcadores = codigos.map((_, i) => `?${i + 1}`).join(', ');
    pedidos = (await db.prepare(`SELECT id, codigo FROM pedidos WHERE codigo IN (${marcadores}) ORDER BY id`).bind(...codigos).all()).results || [];
  } else {
    pedidos = (await db.prepare('SELECT id, codigo FROM pedidos WHERE status = ?1 ORDER BY id').bind(status).all()).results || [];
  }
  const saida = [];
  for (const pedido of pedidos) saida.push({ codigo: pedido.codigo, kits: await kitsDoPedido(db, pedido.id) });
  return saida;
}

export async function marcarEmProducao(db, codigo) {
  const agora = agoraIso();
  const r = await db.prepare(`UPDATE pedidos SET status = 'em_producao', producao_em = ?2, atualizado_em = ?2 WHERE codigo = ?1 AND status = 'pago'`).bind(codigo, agora).run();
  return (r?.meta?.changes ?? 0) > 0;
}

export async function marcarEnviado(db, codigo, rastreio) {
  const agora = agoraIso();
  const r = await db.prepare(`UPDATE pedidos SET status = 'enviado', rastreio = ?3, enviado_em = ?2, atualizado_em = ?2 WHERE codigo = ?1 AND status IN ('pago', 'em_producao', 'enviado')`).bind(codigo, agora, rastreio).run();
  return (r?.meta?.changes ?? 0) > 0;
}

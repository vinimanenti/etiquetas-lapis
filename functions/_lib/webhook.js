// Verificação do webhook do Pagar.me.
// O painel do Pagar.me permite configurar usuário e senha (Basic Auth) no webhook.
import { compararSeguro } from './sessao.js';

export const EVENTOS_ACEITOS = ['order.paid', 'order.payment_failed', 'order.canceled', 'charge.refunded'];

/** Confere o cabeçalho Authorization: Basic com WEBHOOK_USER/WEBHOOK_PASS (tempo constante). */
export async function autenticarWebhook(request, env) {
  const usuario = env.WEBHOOK_USER;
  const senha = env.WEBHOOK_PASS;
  if (!usuario || !senha) return false; // sem credenciais configuradas, nada entra
  const cabecalho = request.headers.get('Authorization') || '';
  if (!cabecalho.startsWith('Basic ')) return false;
  let recebido;
  try { recebido = atob(cabecalho.slice(6).trim()); } catch { return false; }
  return compararSeguro(recebido, `${usuario}:${senha}`, env.SESSION_SECRET || 'webhook');
}

/**
 * Extrai do evento apenas o necessário para LOCALIZAR o pedido:
 * tipo, id do evento e id do pedido no Pagar.me. Nenhum status do corpo é aproveitado.
 */
export function interpretarEvento(corpo) {
  if (!corpo || typeof corpo !== 'object') return null;
  const tipo = typeof corpo.type === 'string' ? corpo.type : '';
  const idEvento = typeof corpo.id === 'string' ? corpo.id.slice(0, 80) : '';
  const dados = corpo.data && typeof corpo.data === 'object' ? corpo.data : {};
  // order.*  → data é o pedido;  charge.* → data é a cobrança, com data.order.id
  const idPedido = tipo.startsWith('charge.') ? dados.order?.id : dados.id;
  if (!tipo || !idEvento || typeof idPedido !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(idPedido)) return null;
  return { tipo, idEvento, idPedido };
}

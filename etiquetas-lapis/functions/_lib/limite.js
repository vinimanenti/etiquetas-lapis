// Rate limit simples por IP usando uma tabela no D1 (janela fixa).
// Em caso de falha do banco, deixa passar (melhor vender do que travar a loja).

export async function limitar(env, chave, limite, janelaSegundos) {
  if (!env.DB) return { permitido: true, restante: limite };
  const agora = Math.floor(Date.now() / 1000);
  const janela = Math.floor(agora / janelaSegundos) * janelaSegundos;
  try {
    const linha = await env.DB.prepare(
      `INSERT INTO limites (chave, janela, contagem) VALUES (?1, ?2, 1)
       ON CONFLICT (chave, janela) DO UPDATE SET contagem = contagem + 1
       RETURNING contagem`
    ).bind(chave, janela).first();
    // Limpeza ocasional das janelas antigas (≈1% das chamadas).
    if (Math.random() < 0.01) {
      await env.DB.prepare('DELETE FROM limites WHERE janela < ?1').bind(agora - 24 * 3600).run();
    }
    const contagem = linha?.contagem ?? 1;
    return { permitido: contagem <= limite, restante: Math.max(0, limite - contagem), reiniciaEm: janela + janelaSegundos - agora };
  } catch (falha) {
    console.error('limite: falha no D1', falha?.message);
    return { permitido: true, restante: limite };
  }
}

/** Regras por rota: [limite, janela em segundos]. */
export function regraPara(metodo, caminho) {
  if (caminho.startsWith('/api/webhooks/')) return { grupo: 'webhook', limite: 600, janela: 60 };
  if (caminho === '/api/admin/login') return { grupo: 'login', limite: 5, janela: 300 };
  if (caminho.startsWith('/api/admin/')) return { grupo: 'admin', limite: 240, janela: 60 };
  if (caminho === '/api/pedidos' && metodo === 'POST') return { grupo: 'pedido', limite: 8, janela: 600 };
  if (caminho === '/api/frete') return { grupo: 'frete', limite: 20, janela: 60 };
  return { grupo: 'geral', limite: 90, janela: 60 };
}

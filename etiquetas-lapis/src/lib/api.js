// Chamadas à API do próprio site.
export class ErroApi extends Error {
  constructor(mensagem, status, dados) {
    super(mensagem);
    this.status = status;
    this.dados = dados;
  }
}

export async function api(caminho, { metodo = 'GET', corpo } = {}) {
  let resposta;
  try {
    resposta = await fetch(caminho, {
      method: metodo,
      headers: corpo ? { 'Content-Type': 'application/json' } : {},
      body: corpo ? JSON.stringify(corpo) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ErroApi('Sem conexão. Confira sua internet e tente de novo.', 0, null);
  }
  let dados = null;
  try { dados = await resposta.json(); } catch { /* sem corpo JSON */ }
  if (!resposta.ok) throw new ErroApi(dados?.erro || 'Algo deu errado. Tente de novo.', resposta.status, dados);
  return dados;
}

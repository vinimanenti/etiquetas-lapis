// localStorage com try/catch: pode faltar (modo privado, Safari antigo) e não pode derrubar a loja.
const memoria = new Map();

export function ler(chave, padrao) {
  try {
    const bruto = localStorage.getItem(chave);
    return bruto === null ? padrao : JSON.parse(bruto);
  } catch {
    return memoria.has(chave) ? memoria.get(chave) : padrao;
  }
}

export function gravar(chave, valor) {
  memoria.set(chave, valor);
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* sem armazenamento: fica só na memória */ }
}

export function apagar(chave) {
  memoria.delete(chave);
  try { localStorage.removeItem(chave); } catch { /* idem */ }
}

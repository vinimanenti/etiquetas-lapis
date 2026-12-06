// Exportação no formato que a aba "Lápis" do Sticker Studio importa:
// colunas ID, Nome_1, Nome_2, Nome_3 (as demais colunas são ignoradas pelo importador).
//
// O Sticker Studio exige IDs únicos, uma linha por cartela. Por isso:
//   - pedido com 1 kit  → ID = código do pedido            (ex.: EL7K2M9QXA)
//   - pedido com N kits → ID = código + "-" + nº do kit    (ex.: EL7K2M9QXA-1, EL7K2M9QXA-2)

const COLUNAS = ['ID', 'Nome_1', 'Nome_2', 'Nome_3', 'Variacao', 'Fonte'];

/** Escapa a célula e neutraliza fórmulas (=, +, -, @) — mesma convenção do Sticker Studio. */
export function celulaCsv(valor) {
  let celula = String(valor ?? '');
  if (/^[\s﻿]*[=+@-]/u.test(celula) || /^[\t\r\n]/u.test(celula)) celula = `'${celula}`;
  return /[",;\r\n]/u.test(celula) ? `"${celula.replace(/"/g, '""')}"` : celula;
}

/** `pedidos` = [{ codigo, kits: [{ nome_1, nome_2, nome_3, quantidade, variacao_nome, fonte }] }] */
export function gerarCsvLapis(pedidos) {
  const linhas = [COLUNAS];
  for (const pedido of pedidos) {
    // Cada unidade de cada kit vira uma cartela (uma linha).
    const cartelas = [];
    for (const kit of pedido.kits) {
      for (let unidade = 0; unidade < (kit.quantidade || 1); unidade++) cartelas.push(kit);
    }
    cartelas.forEach((kit, indice) => {
      const id = cartelas.length > 1 ? `${pedido.codigo}-${indice + 1}` : pedido.codigo;
      linhas.push([id, kit.nome_1, kit.nome_2 || '', kit.nome_3 || '', kit.variacao_nome || '', kit.fonte || '']);
    });
  }
  return '﻿' + linhas.map((linha) => linha.map(celulaCsv).join(',')).join('\r\n') + '\r\n';
}

// Catálogo da loja — ÚNICA fonte de preços.
// O servidor sempre recalcula o total a partir daqui; o front apenas exibe.
// Este arquivo é só dados + funções puras (pode ser importado pelo front e pelas Functions).

export const PRODUTO = {
  nome: 'Etiquetas Escolares Personalizadas para Lápis',
  descricaoCurta: 'Kit com 150 etiquetas personalizadas para lápis, canetas, lapiseiras e materiais escolares.',
};

export const LIMITES = {
  etiquetasPorKit: 150,
  nomesPorKit: 3,
  caracteresPorNome: 30,
  kitsPorPedido: 20,
  diasProducao: 3, // dias úteis antes do envio (produção sob encomenda)
  parcelasSemJuros: 4, // máximo de parcelas no cartão (os juros, se houver, são do Mercado Pago)
  parcelaMinimaCentavos: 500,
};

// `previa` controla o fundo usado na prévia ao vivo do personalizador.
export const VARIACOES = [
  {
    id: 'vinil-branco',
    nome: 'Vinil Branco',
    descricao: 'Fundo branco, ótima visibilidade do nome.',
    idealPara: 'Qualquer lápis ou caneta — o nome aparece bem em todas as cores.',
    precoCentavos: 2490,
    precoDeCentavos: 3090,
    previa: 'branco',
  },
  {
    id: 'vinil-transparente',
    nome: 'Vinil Transparente',
    descricao: 'Fundo transparente, acabamento discreto e delicado.',
    idealPara: 'Lápis e canetas de cores claras, deixando a estampa do material aparecer.',
    precoCentavos: 2490,
    precoDeCentavos: 3090,
    previa: 'transparente',
  },
  {
    id: 'dtf-uv-branco',
    nome: 'DTF UV Branco',
    descricao: 'Letras brancas em relevo com verniz brilhante, sem fundo aparente.',
    idealPara: 'Lápis escuros: pretos, azul-marinho, verdes e coloridos fortes.',
    precoCentavos: 3990,
    precoDeCentavos: 4990,
    previa: 'uv-branco',
  },
  {
    id: 'dtf-uv-preto',
    nome: 'DTF UV Preto',
    descricao: 'Letras pretas em relevo com verniz brilhante, sem fundo aparente.',
    idealPara: 'Lápis claros: amarelos, madeira natural, tons pastel.',
    precoCentavos: 3990,
    precoDeCentavos: 4990,
    previa: 'uv-preto',
  },
];

export const FONTES = [
  { id: 'cursiva', nome: 'Cursiva', familia: 'Cookie' },
  { id: 'bastao', nome: 'Bastão', familia: 'Bebas Neue' },
];

export function buscarVariacao(id) {
  return VARIACOES.find((v) => v.id === id) || null;
}

export function buscarFonte(id) {
  return FONTES.find((f) => f.id === id) || null;
}

/** Quantas etiquetas cada nome recebe (1 nome = 150; 2 = 75 cada; 3 = 50 cada). */
export function etiquetasPorNome(quantidadeDeNomes) {
  if (!Number.isInteger(quantidadeDeNomes) || quantidadeDeNomes < 1 || quantidadeDeNomes > LIMITES.nomesPorKit) {
    throw new Error('Quantidade de nomes inválida.');
  }
  return LIMITES.etiquetasPorKit / quantidadeDeNomes;
}

/** Total de kits (soma das quantidades) de uma lista de itens. */
export function totalDeKits(itens) {
  return itens.reduce((soma, item) => soma + item.quantidade, 0);
}

/**
 * Subtotal em centavos. Ignora qualquer preço vindo de fora: só usa o catálogo.
 * Lança erro se a variação não existir ou a quantidade for inválida.
 */
export function calcularSubtotal(itens) {
  if (!Array.isArray(itens) || itens.length === 0) throw new Error('Carrinho vazio.');
  let subtotal = 0;
  for (const item of itens) {
    const variacao = buscarVariacao(item.variacao);
    if (!variacao) throw new Error('Variação inexistente.');
    if (!Number.isInteger(item.quantidade) || item.quantidade < 1) throw new Error('Quantidade inválida.');
    subtotal += variacao.precoCentavos * item.quantidade;
  }
  return subtotal;
}

/** Opções de parcelamento (até 4x, respeitando a parcela mínima). */
export function parcelas(totalCentavos) {
  const opcoes = [];
  for (let numero = 1; numero <= LIMITES.parcelasSemJuros; numero++) {
    if (numero > 1 && Math.floor(totalCentavos / numero) < LIMITES.parcelaMinimaCentavos) break;
    opcoes.push({ number: numero, total: totalCentavos });
  }
  return opcoes;
}

export function formatarBRL(centavos) {
  const valor = (Math.round(centavos) / 100).toFixed(2).replace('.', ',');
  return 'R$ ' + valor.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

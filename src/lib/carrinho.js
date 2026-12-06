// Carrinho no navegador. Os preços exibidos vêm do catálogo; o servidor recalcula tudo no pedido.
import { LIMITES, buscarVariacao, buscarFonte, calcularSubtotal, totalDeKits } from '../../functions/_lib/catalog.js';
import { validarItens } from '../../functions/_lib/validation.js';
import { ler, gravar, apagar } from './armazenamento.js';

const CHAVE = 'el_carrinho_v1';
const ouvintes = new Set();

function carregar() {
  const bruto = ler(CHAVE, []);
  if (!Array.isArray(bruto)) return [];
  // Descarta itens que não passam mais na validação (ex.: variação retirada do catálogo).
  return bruto.filter((item) => validarItens([{ ...item, quantidade: item.quantidade }]).ok).map((item) => ({ ...item, id: item.id || novoId() }));
}

let itens = carregar();

function novoId() {
  return Math.random().toString(36).slice(2, 10);
}

function salvar() {
  gravar(CHAVE, itens);
  ouvintes.forEach((fn) => fn(itens));
}

export const obterItens = () => itens.map((item) => ({ ...item, nomes: [...item.nomes] }));
export const aoMudar = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };
export const totalKits = () => totalDeKits(itens);
export const subtotal = () => (itens.length ? calcularSubtotal(itens) : 0);

/** Adiciona um kit. Retorna { ok, erro }. */
export function adicionar({ variacao, fonte, nomes, quantidade = 1 }) {
  const validacao = validarItens([{ variacao, fonte, nomes, quantidade }]);
  if (!validacao.ok) return { ok: false, erro: validacao.erros[0].replace(/^Kit 1: /, '') };
  if (totalDeKits(itens) + quantidade > LIMITES.kitsPorPedido) {
    return { ok: false, erro: `O pedido pode ter no máximo ${LIMITES.kitsPorPedido} kits.` };
  }
  itens.push({ id: novoId(), ...validacao.itens[0] });
  salvar();
  return { ok: true };
}

export function alterarQuantidade(id, quantidade) {
  const item = itens.find((i) => i.id === id);
  if (!item) return;
  const outros = totalDeKits(itens) - item.quantidade;
  item.quantidade = Math.max(1, Math.min(quantidade, LIMITES.kitsPorPedido - outros));
  salvar();
}

export function remover(id) {
  itens = itens.filter((i) => i.id !== id);
  salvar();
}

export function esvaziar() {
  itens = [];
  apagar(CHAVE);
  ouvintes.forEach((fn) => fn(itens));
}

/** Itens no formato que a API espera (sem o id local). */
export const paraApi = () => itens.map(({ variacao, fonte, nomes, quantidade }) => ({ variacao, fonte, nomes, quantidade }));

export const descreverItem = (item) => ({
  variacao: buscarVariacao(item.variacao),
  fonte: buscarFonte(item.fonte),
});

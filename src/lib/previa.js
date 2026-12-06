// Prévia ao vivo: um lápis em SVG com a etiqueta aplicada, e um pedaço da cartela.
import { buscarFonte, buscarVariacao, etiquetasPorNome } from '../../functions/_lib/catalog.js';
import { svgEl } from './dom.js';

export const CORES_LAPIS = [
  { id: 'amarelo', nome: 'Amarelo', corpo: '#f5c518', escuro: '#d9a90a', claro: '#ffe066' },
  { id: 'madeira', nome: 'Madeira', corpo: '#e2bf8a', escuro: '#c9a06a', claro: '#f2d8ad' },
  { id: 'rosa', nome: 'Rosa', corpo: '#f28aad', escuro: '#d86b90', claro: '#ffb3cc' },
  { id: 'azul', nome: 'Azul', corpo: '#2f6fe4', escuro: '#1f52b5', claro: '#5d93f5' },
  { id: 'preto', nome: 'Preto', corpo: '#2b2d33', escuro: '#18191d', claro: '#45484f' },
];

// Lápis mais indicado para mostrar cada variação.
export const LAPIS_SUGERIDO = { 'vinil-branco': 'azul', 'vinil-transparente': 'amarelo', 'dtf-uv-branco': 'preto', 'dtf-uv-preto': 'madeira' };

const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;

/** Maior tamanho de fonte (px) em que o texto cabe em `largura`. */
export function tamanhoQueCabe(texto, familia, largura, maximo) {
  const ctx = canvas?.getContext('2d');
  if (!ctx || !texto) return maximo;
  ctx.font = `${maximo}px "${familia}"`;
  const medida = ctx.measureText(texto).width || 1;
  return Math.max(10, Math.min(maximo, (maximo * largura) / medida));
}

function estiloEtiqueta(previa) {
  switch (previa) {
    case 'branco': return { fundo: '#ffffff', fundoOpacidade: 1, tinta: '#1b1c20', relevo: false };
    case 'transparente': return { fundo: '#ffffff', fundoOpacidade: 0.16, tinta: '#1b1c20', relevo: false };
    case 'uv-branco': return { fundo: null, tinta: '#ffffff', relevo: true };
    case 'uv-preto': return { fundo: null, tinta: '#111214', relevo: true };
    default: return { fundo: '#ffffff', fundoOpacidade: 1, tinta: '#1b1c20', relevo: false };
  }
}

let contadorId = 0;

/** Desenha o lápis com a etiqueta. Retorna o elemento <svg>. */
export function desenharLapis({ nome, variacao, fonte, cor = 'amarelo', titulo = 'Prévia da etiqueta no lápis' }) {
  const v = buscarVariacao(variacao) || buscarVariacao('vinil-branco');
  const f = buscarFonte(fonte) || buscarFonte('cursiva');
  const c = CORES_LAPIS.find((x) => x.id === cor) || CORES_LAPIS[0];
  const estilo = estiloEtiqueta(v.previa);
  const id = `lp${++contadorId}`;

  const svg = svgEl('svg', { viewBox: '0 0 640 130', role: 'img', 'aria-label': `${titulo}: ${nome || 'sem nome'}`, class: 'lapis-svg' });
  const defs = svgEl('defs');
  const gradCorpo = svgEl('linearGradient', { id: `${id}c`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, c.claro], [0.34, c.claro], [0.35, c.corpo], [0.66, c.corpo], [0.67, c.escuro], [1, c.escuro]].forEach(([o, cor2]) => gradCorpo.append(svgEl('stop', { offset: o, 'stop-color': cor2 })));
  const gradMetal = svgEl('linearGradient', { id: `${id}m`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, '#f4f5f7'], [0.45, '#b9bdc4'], [1, '#7d828b']].forEach(([o, cor2]) => gradMetal.append(svgEl('stop', { offset: o, 'stop-color': cor2 })));
  const gradBrilho = svgEl('linearGradient', { id: `${id}b`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, 'rgba(255,255,255,0.75)'], [0.25, 'rgba(255,255,255,0.08)'], [0.8, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.12)']].forEach(([o, cor2]) => gradBrilho.append(svgEl('stop', { offset: o, 'stop-color': cor2 })));
  const sombraTexto = svgEl('filter', { id: `${id}r`, x: '-10%', y: '-30%', width: '120%', height: '160%' });
  sombraTexto.append(svgEl('feDropShadow', { dx: 0, dy: 1.6, stdDeviation: 0.8, 'flood-color': '#000', 'flood-opacity': 0.45 }));
  defs.append(gradCorpo, gradMetal, gradBrilho, sombraTexto);
  svg.append(defs);

  // Sombra no chão
  svg.append(svgEl('ellipse', { cx: 330, cy: 118, rx: 280, ry: 7, fill: 'rgba(30,20,0,0.14)' }));
  // Ponta: madeira + grafite
  svg.append(svgEl('path', { d: 'M118 28 L30 65 L118 102 Z', fill: '#efcf9f' }));
  svg.append(svgEl('path', { d: 'M118 28 L30 65 L118 65 Z', fill: '#f7deb6' }));
  svg.append(svgEl('path', { d: 'M56 54 L30 65 L56 76 Z', fill: '#3a3c42' }));
  // Corpo
  svg.append(svgEl('rect', { x: 116, y: 28, width: 410, height: 74, fill: `url(#${id}c)` }));
  svg.append(svgEl('path', { d: 'M116 28 Q126 65 116 102 L122 102 Q132 65 122 28 Z', fill: 'rgba(0,0,0,0.12)' }));
  // Ponteira de metal + borracha
  svg.append(svgEl('rect', { x: 524, y: 26, width: 50, height: 78, fill: `url(#${id}m)` }));
  [536, 548, 560].forEach((x) => svg.append(svgEl('rect', { x, y: 26, width: 3, height: 78, fill: 'rgba(0,0,0,0.18)' })));
  svg.append(svgEl('path', { d: 'M574 28 H604 Q616 28 616 42 V88 Q616 102 604 102 H574 Z', fill: '#f4889d' }));
  svg.append(svgEl('path', { d: 'M574 28 H604 Q616 28 616 42 V50 H574 Z', fill: 'rgba(255,255,255,0.35)' }));

  // Etiqueta (50 × 18 mm, enrolada no corpo)
  const etiqueta = { x: 196, y: 30, w: 266, h: 70 };
  if (estilo.fundo) {
    svg.append(svgEl('rect', { x: etiqueta.x, y: etiqueta.y, width: etiqueta.w, height: etiqueta.h, rx: 3, fill: estilo.fundo, 'fill-opacity': estilo.fundoOpacidade, stroke: 'rgba(0,0,0,0.08)' }));
  }
  const texto = (nome || '').trim() || 'Seu nome';
  const familia = f.familia;
  const tamanho = tamanhoQueCabe(texto, familia, etiqueta.w - 34, f.id === 'bastao' ? 50 : 56);
  const t = svgEl('text', {
    x: etiqueta.x + etiqueta.w / 2,
    y: etiqueta.y + etiqueta.h / 2 + tamanho * (f.id === 'bastao' ? 0.34 : 0.3),
    'text-anchor': 'middle',
    'font-family': `"${familia}", cursive`,
    'font-size': tamanho.toFixed(1),
    fill: estilo.tinta,
    ...(estilo.relevo ? { filter: `url(#${id}r)` } : {}),
    ...(nome ? {} : { 'fill-opacity': 0.4 }),
  });
  t.textContent = texto;
  svg.append(t);
  // Brilho do verniz/vinil por cima de tudo na área da etiqueta
  svg.append(svgEl('rect', { x: estilo.fundo ? etiqueta.x : 116, y: etiqueta.y, width: estilo.fundo ? etiqueta.w : 410, height: etiqueta.h, rx: 3, fill: `url(#${id}b)`, 'pointer-events': 'none' }));
  return svg;
}

/** Pedaço da cartela (6 colunas) com os nomes na proporção de cada um. */
export function desenharCartela({ nomes, variacao, fonte }) {
  const v = buscarVariacao(variacao) || buscarVariacao('vinil-branco');
  const f = buscarFonte(fonte) || buscarFonte('cursiva');
  const lista = nomes.map((n) => n.trim()).filter(Boolean);
  const nomesUsados = lista.length ? lista : ['Seu nome'];
  const porNome = etiquetasPorNome(nomesUsados.length);
  const colunas = 6, linhas = 6, w = 100, h = 36, gap = 6;
  const largura = colunas * w + (colunas - 1) * gap, altura = linhas * h + (linhas - 1) * gap;
  const escura = v.previa === 'uv-branco';
  const svg = svgEl('svg', { viewBox: `-12 -12 ${largura + 24} ${altura + 24}`, role: 'img', class: 'cartela-svg', 'aria-label': `Cartela com ${nomesUsados.map((n) => `${porNome} etiquetas de ${n}`).join(', ')}` });
  svg.append(svgEl('rect', { x: -12, y: -12, width: largura + 24, height: altura + 24, rx: 10, fill: escura ? '#2b2d33' : v.previa === 'transparente' ? 'url(#xadrez)' : '#fbfaf6' }));
  if (v.previa === 'transparente') {
    const defs = svgEl('defs');
    const padrao = svgEl('pattern', { id: 'xadrez', width: 16, height: 16, patternUnits: 'userSpaceOnUse' });
    padrao.append(svgEl('rect', { width: 16, height: 16, fill: '#ffffff' }), svgEl('rect', { width: 8, height: 8, fill: '#eceae4' }), svgEl('rect', { x: 8, y: 8, width: 8, height: 8, fill: '#eceae4' }));
    defs.append(padrao);
    svg.prepend(defs);
  }
  // As linhas da prévia dividem os nomes na mesma proporção da cartela real.
  const celulas = colunas * linhas;
  for (let i = 0; i < celulas; i++) {
    const indiceNome = Math.min(nomesUsados.length - 1, Math.floor((i / celulas) * nomesUsados.length));
    const nome = nomesUsados[indiceNome];
    const x = (i % colunas) * (w + gap), y = Math.floor(i / colunas) * (h + gap);
    svg.append(svgEl('rect', { x, y, width: w, height: h, rx: 4, fill: v.previa === 'branco' ? '#fff' : 'none', stroke: escura ? 'rgba(255,255,255,0.25)' : 'rgba(225,40,120,0.35)', 'stroke-dasharray': '3 3' }));
    const tamanho = tamanhoQueCabe(nome, f.familia, w - 12, f.id === 'bastao' ? 22 : 24);
    const t = svgEl('text', { x: x + w / 2, y: y + h / 2 + tamanho * 0.32, 'text-anchor': 'middle', 'font-family': `"${f.familia}", cursive`, 'font-size': tamanho.toFixed(1), fill: escura ? '#fff' : '#1b1c20', ...(lista.length ? {} : { 'fill-opacity': 0.35 }) });
    t.textContent = nome;
    svg.append(t);
  }
  return svg;
}

// Cabeçalho, rodapé e gaveta do carrinho, iguais em todas as páginas da loja.
import '@fontsource-variable/fredoka/wght.css';
import '@fontsource-variable/figtree/wght.css';
import '@fontsource/cookie/400.css';
import '@fontsource/bebas-neue/400.css';
import '../styles/base.css';
import { formatarBRL, etiquetasPorNome } from '../../functions/_lib/catalog.js';
import { LOJA, linkWhatsApp } from '../config.js';
import * as carrinho from './carrinho.js';
import { $, el, anunciar } from './dom.js';

const ICONE_LAPIS = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21l1.6-5.2L16.9 3.5a2 2 0 012.8 0l.8.8a2 2 0 010 2.8L8.2 19.4z" fill="#fff" stroke="#22242a" stroke-width="2" stroke-linejoin="round"/><path d="M3 21l1.6-5.2 3.6 3.6z" fill="#22242a"/></svg>`;

export function montarTopo({ comCarrinho = true, links = true } = {}) {
  const alvo = $('#topo');
  if (!alvo) return;
  alvo.className = 'topo';
  const marca = el('a', { class: 'marca', href: '/' });
  const icone = el('span', { class: 'marca-icone' });
  icone.innerHTML = ICONE_LAPIS; // SVG fixo do próprio código
  marca.append(icone, el('span', {}, LOJA.nome, el('small', {}, 'Etiquetas personalizadas')));
  const conteudo = el('div', { class: 'recipiente' }, marca);
  if (links) {
    conteudo.append(el('nav', { class: 'menu', 'aria-label': 'Seções' },
      el('a', { href: '/#modelos' }, 'Modelos'),
      el('a', { href: '/#personalizar' }, 'Personalizar'),
      el('a', { href: '/#como-funciona' }, 'Como funciona'),
      el('a', { href: '/#duvidas' }, 'Dúvidas')));
  }
  if (comCarrinho) {
    const contador = el('span', { class: 'contador', 'aria-hidden': 'true' });
    const botao = el('button', { class: 'botao botao-claro botao-carrinho', type: 'button', 'aria-haspopup': 'dialog', onclick: abrirGaveta }, 'Carrinho', contador);
    const atualizar = () => {
      const n = carrinho.totalKits();
      contador.textContent = String(n);
      contador.dataset.zero = String(n === 0);
      botao.setAttribute('aria-label', n ? `Carrinho, ${n} ${n === 1 ? 'kit' : 'kits'}` : 'Carrinho vazio');
    };
    carrinho.aoMudar(atualizar);
    atualizar();
    conteudo.append(botao);
    montarGaveta();
  }
  alvo.replaceChildren(conteudo);
}

export function montarRodape() {
  const alvo = $('#rodape');
  if (!alvo) return;
  alvo.className = 'rodape';
  alvo.replaceChildren(el('div', { class: 'recipiente' },
    el('div', { class: 'rodape-grade' },
      el('div', {},
        el('h3', {}, LOJA.nome),
        el('p', {}, 'Etiquetas escolares personalizadas, produzidas por nós em Garça/SP e enviadas para todo o Brasil.'),
        el('p', {}, el('a', { href: linkWhatsApp(), target: '_blank', rel: 'noopener' }, 'Falar no WhatsApp'))),
      el('div', {},
        el('h3', {}, 'Ajuda'),
        el('ul', {},
          el('li', {}, el('a', { href: '/pedido' }, 'Acompanhar pedido')),
          el('li', {}, el('a', { href: '/#duvidas' }, 'Dúvidas frequentes')),
          el('li', {}, el('a', { href: '/trocas' }, 'Trocas e devoluções')),
          el('li', {}, el('a', { href: '/privacidade' }, 'Privacidade')))),
      el('div', {},
        el('h3', {}, 'Pagamento seguro'),
        el('p', {}, 'Pix, cartão de crédito em até 4x sem juros ou boleto, processados pelo Pagar.me (Stone).'))),
    el('div', { class: 'rodape-fim' },
      el('span', {}, `${LOJA.razaoSocial} · CNPJ ${LOJA.cnpj}`),
      el('span', {}, `© ${new Date().getFullYear()} ${LOJA.nome}`))));
}

/* ---------- Gaveta do carrinho ---------- */
let gaveta, fundo, ultimoFoco;

function montarGaveta() {
  if (gaveta) return;
  fundo = el('div', { class: 'fundo-gaveta', hidden: true, onclick: fecharGaveta });
  gaveta = el('aside', { class: 'gaveta', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gaveta-titulo', hidden: true, tabindex: '-1' });
  gaveta.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') fecharGaveta();
    if (evento.key === 'Tab') prenderFoco(evento);
  });
  document.body.append(fundo, gaveta);
  carrinho.aoMudar(desenharGaveta);
  desenharGaveta();
}

function prenderFoco(evento) {
  const focaveis = [...gaveta.querySelectorAll('button, a[href], input')].filter((e) => !e.disabled);
  if (!focaveis.length) return;
  const primeiro = focaveis[0], ultimo = focaveis[focaveis.length - 1];
  if (evento.shiftKey && document.activeElement === primeiro) { evento.preventDefault(); ultimo.focus(); }
  else if (!evento.shiftKey && document.activeElement === ultimo) { evento.preventDefault(); primeiro.focus(); }
}

export function abrirGaveta() {
  montarGaveta();
  ultimoFoco = document.activeElement;
  fundo.hidden = false; gaveta.hidden = false;
  requestAnimationFrame(() => { fundo.classList.add('aberta'); gaveta.classList.add('aberta'); });
  document.body.style.overflow = 'hidden';
  setTimeout(() => gaveta.querySelector('.fechar')?.focus(), 50);
}

export function fecharGaveta() {
  if (!gaveta || gaveta.hidden) return;
  fundo.classList.remove('aberta'); gaveta.classList.remove('aberta');
  document.body.style.overflow = '';
  setTimeout(() => { fundo.hidden = true; gaveta.hidden = true; }, 250);
  ultimoFoco?.focus?.();
}

function desenharGaveta() {
  const itens = carrinho.obterItens();
  const topo = el('div', { class: 'gaveta-topo' },
    el('h2', { id: 'gaveta-titulo' }, 'Seu carrinho'),
    el('button', { class: 'fechar', type: 'button', 'aria-label': 'Fechar carrinho', onclick: fecharGaveta }, '×'));
  const lista = el('div', { class: 'gaveta-itens' });
  if (!itens.length) {
    lista.append(el('div', { class: 'carrinho-vazio' },
      el('p', {}, el('strong', {}, 'Seu carrinho está vazio.')),
      el('p', {}, 'Personalize um kit com os nomes da criançada.'),
      el('a', { class: 'botao', href: '/#personalizar', onclick: fecharGaveta }, 'Personalizar agora')));
  }
  for (const item of itens) {
    const { variacao, fonte } = carrinho.descreverItem(item);
    const porNome = etiquetasPorNome(item.nomes.length);
    const passo = el('div', { class: 'passo', role: 'group', 'aria-label': 'Quantidade de kits' },
      el('button', { type: 'button', 'aria-label': 'Diminuir', onclick: () => { carrinho.alterarQuantidade(item.id, item.quantidade - 1); } }, '−'),
      el('output', { 'aria-live': 'polite' }, String(item.quantidade)),
      el('button', { type: 'button', 'aria-label': 'Aumentar', onclick: () => { carrinho.alterarQuantidade(item.id, item.quantidade + 1); } }, '+'));
    lista.append(el('article', { class: 'cartao item-carrinho' },
      el('h3', {}, `Kit 150 · ${variacao.nome}`),
      el('div', { class: 'ajuda' }, `Fonte ${fonte.nome} · ${porNome} etiquetas por nome`),
      el('div', { class: 'nomes' }, item.nomes.map((nome) => el('span', { class: 'chip-nome' }, nome))),
      el('div', { class: 'item-acoes' },
        passo,
        el('strong', { class: 'preco' }, formatarBRL(variacao.precoCentavos * item.quantidade)),
        el('button', { class: 'botao-texto', type: 'button', onclick: () => { carrinho.remover(item.id); anunciar('Kit removido do carrinho.'); } }, 'Remover'))));
  }
  const rodape = el('div', { class: 'gaveta-rodape' },
    el('div', { class: 'linha-total' }, el('span', {}, 'Subtotal'), el('strong', {}, formatarBRL(carrinho.subtotal()))),
    el('div', { class: 'ajuda' }, 'O frete é calculado no próximo passo, pelo seu CEP.'),
    itens.length
      ? el('a', { class: 'botao botao-escuro botao-bloco botao-grande', href: '/checkout' }, 'Finalizar compra')
      : null);
  gaveta.replaceChildren(topo, lista, rodape);
}

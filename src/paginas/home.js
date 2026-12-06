// Página inicial: modelos, personalizador com prévia ao vivo e galeria.
import '../styles/home.css';
import { FONTES, LIMITES, VARIACOES, buscarVariacao, etiquetasPorNome, formatarBRL } from '../../functions/_lib/catalog.js';
import { validarNomeEtiqueta } from '../../functions/_lib/validation.js';
import { FOTOS, PROVA_SOCIAL, linkWhatsApp } from '../config.js';
import * as carrinho from '../lib/carrinho.js';
import { montarTopo, montarRodape, abrirGaveta } from '../lib/comum.js';
import { $, $$, el, anunciar } from '../lib/dom.js';
import { CORES_LAPIS, LAPIS_SUGERIDO, desenharCartela, desenharLapis } from '../lib/previa.js';

montarTopo();
montarRodape();

$('[data-prova]').textContent = `${PROVA_SOCIAL.nota} de média · ${PROVA_SOCIAL.vendidos} kits vendidos na Shopee`;
$$('[data-whatsapp]').forEach((a) => { a.href = linkWhatsApp(); a.target = '_blank'; a.rel = 'noopener'; });

/* ---------- Estado do personalizador ---------- */
const estado = { variacao: 'vinil-branco', fonte: 'cursiva', nomes: [''], quantidade: 1, cor: LAPIS_SUGERIDO['vinil-branco'], corEscolhida: false };

/* ---------- Modelos ---------- */
function montarModelos() {
  const grade = $('[data-modelos]');
  grade.replaceChildren(...VARIACOES.map((v) => el('article', { class: 'cartao modelo' },
    el('div', { class: 'modelo-foto' },
      el('img', { src: FOTOS.variacoes[v.id] || FOTOS.principal, alt: `Etiquetas ${v.nome} aplicadas em lápis`, loading: 'lazy', width: 600, height: 600 }),
      v.precoCentavos > 3000 ? el('span', { class: 'selo modelo-faixa' }, 'Relevo + verniz') : null),
    el('div', { class: 'modelo-corpo' },
      el('h3', {}, v.nome),
      el('p', { class: 'ideal' }, v.descricao, ' ', el('strong', {}, 'Ideal para: '), v.idealPara.replace(/\.$/, '').toLowerCase(), '.'),
      el('div', { class: 'modelo-preco' }, el('span', { class: 'preco-de' }, formatarBRL(v.precoDeCentavos)), el('strong', { class: 'preco' }, formatarBRL(v.precoCentavos))),
      el('a', { class: 'botao', href: '#personalizar', onclick: () => escolherVariacao(v.id) }, 'Escolher este')))));
}

/* ---------- Formulário ---------- */
function montarOpcoes() {
  $('[data-opcoes-variacao]').replaceChildren(...VARIACOES.map((v) => el('div', { class: 'opcao' },
    el('input', { type: 'radio', name: 'variacao', id: `var-${v.id}`, value: v.id, checked: v.id === estado.variacao, onchange: () => escolherVariacao(v.id) }),
    el('label', { for: `var-${v.id}` }, el('strong', {}, v.nome), el('small', {}, v.descricao), el('span', { class: 'preco' }, formatarBRL(v.precoCentavos))))));

  $('[data-opcoes-fonte]').replaceChildren(...FONTES.map((f) => el('div', { class: 'opcao' },
    el('input', { type: 'radio', name: 'fonte', id: `fonte-${f.id}`, value: f.id, checked: f.id === estado.fonte, onchange: () => { estado.fonte = f.id; atualizarPrevia(); } }),
    el('label', { for: `fonte-${f.id}` }, el('span', { class: 'amostra-fonte', style: `font-family: "${f.familia}"` }, f.id === 'bastao' ? 'ANA CLARA' : 'Ana Clara'), el('small', {}, f.nome)))));

  $('[data-cores]').replaceChildren(...CORES_LAPIS.map((c) => el('button', {
    type: 'button', role: 'radio', class: 'cor-lapis', style: `background:${c.corpo}`, 'aria-label': `Lápis ${c.nome}`, 'aria-checked': String(c.id === estado.cor), dataset: { cor: c.id },
    onclick: () => { estado.cor = c.id; estado.corEscolhida = true; atualizarCores(); atualizarPrevia(); },
  })));
}

function atualizarCores() {
  $$('.cor-lapis').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.cor === estado.cor)));
}

function escolherVariacao(id) {
  estado.variacao = id;
  const radio = $(`#var-${id}`);
  if (radio) radio.checked = true;
  if (!estado.corEscolhida) { estado.cor = LAPIS_SUGERIDO[id]; atualizarCores(); }
  atualizarPrevia();
}

function montarNomes() {
  const lista = $('[data-nomes]');
  lista.replaceChildren(...estado.nomes.map((nome, indice) => {
    const id = `nome-${indice}`;
    const entrada = el('input', {
      id, type: 'text', value: nome, maxlength: LIMITES.caracteresPorNome, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false',
      placeholder: ['Ex.: Helena Souza', 'Ex.: Miguel', 'Ex.: Laura'][indice], 'aria-describedby': `${id}-cont ${id}-erro`,
      oninput: (evento) => { estado.nomes[indice] = evento.target.value; contador.textContent = `${[...evento.target.value].length}/${LIMITES.caracteresPorNome}`; validarCampo(evento.target, indice, false); atualizarPrevia(); },
      onblur: (evento) => validarCampo(evento.target, indice, true),
    });
    const contador = el('div', { class: 'contagem-nome', id: `${id}-cont` }, `${[...nome].length}/${LIMITES.caracteresPorNome}`);
    const campo = el('div', { class: 'campo' },
      el('label', { for: id }, estado.nomes.length > 1 ? `Nome ${indice + 1} · ${etiquetasPorNome(estado.nomes.length)} etiquetas` : 'Nome · 150 etiquetas'),
      entrada, el('div', { class: 'erro-campo', id: `${id}-erro`, role: 'alert' }), contador);
    const linha = el('div', { class: 'linha-nome' }, campo);
    if (estado.nomes.length > 1) {
      linha.append(el('button', { type: 'button', class: 'remover', 'aria-label': `Remover nome ${indice + 1}`, style: 'margin-top: 29px', onclick: () => { estado.nomes.splice(indice, 1); montarNomes(); atualizarPrevia(); $(`#nome-${Math.max(0, indice - 1)}`)?.focus(); } }, '×'));
    }
    return linha;
  }));
  $('[data-add-nome]').hidden = estado.nomes.length >= LIMITES.nomesPorKit;
}

function validarCampo(entrada, indice, mostrarVazio) {
  const valor = estado.nomes[indice];
  const resultado = validarNomeEtiqueta(valor);
  const mostrar = !resultado.ok && (mostrarVazio || valor.trim() !== '');
  entrada.setAttribute('aria-invalid', String(mostrar));
  $(`#nome-${indice}-erro`).textContent = mostrar ? resultado.erro : '';
  return resultado.ok;
}

$('[data-add-nome]').addEventListener('click', () => {
  if (estado.nomes.length >= LIMITES.nomesPorKit) return;
  estado.nomes.push('');
  montarNomes();
  atualizarPrevia();
  $(`#nome-${estado.nomes.length - 1}`).focus();
});

$$('[data-qtd]').forEach((botao) => botao.addEventListener('click', () => {
  estado.quantidade = Math.max(1, Math.min(LIMITES.kitsPorPedido, estado.quantidade + Number(botao.dataset.qtd)));
  $('[data-qtd-valor]').textContent = String(estado.quantidade);
  atualizarPreco();
}));

function atualizarPreco() {
  const v = buscarVariacao(estado.variacao);
  $('[data-preco]').textContent = formatarBRL(v.precoCentavos * estado.quantidade);
  $('[data-preco-de]').textContent = formatarBRL(v.precoDeCentavos * estado.quantidade);
}

/* ---------- Prévia ---------- */
let quadro = 0;
function atualizarPrevia() {
  cancelAnimationFrame(quadro);
  quadro = requestAnimationFrame(() => {
    const preenchidos = estado.nomes.map((n) => n.trim()).filter(Boolean);
    const nomeLapis = preenchidos[0] || '';
    $('[data-previa-lapis]').replaceChildren(desenharLapis({ nome: nomeLapis, variacao: estado.variacao, fonte: estado.fonte, cor: estado.cor }));
    // No celular a prévia grande fica longe dos campos: uma cópia pequena acompanha a digitação.
    $('[data-previa-mini]').replaceChildren(desenharLapis({ nome: nomeLapis, variacao: estado.variacao, fonte: estado.fonte, cor: estado.cor }));
    $('[data-previa-cartela]').replaceChildren(desenharCartela({ nomes: estado.nomes, variacao: estado.variacao, fonte: estado.fonte }));
    const n = Math.max(1, estado.nomes.length);
    $('[data-distribuicao]').textContent = n === 1 ? '150 etiquetas com o mesmo nome' : `${etiquetasPorNome(n)} etiquetas de cada nome`;
    atualizarPreco();
  });
}

/* ---------- Adicionar ao carrinho ---------- */
$('[data-form-kit]').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const aviso = $('[data-erro-kit]');
  aviso.hidden = true;
  const validos = estado.nomes.map((_, i) => validarCampo($(`#nome-${i}`), i, true));
  const primeiroInvalido = validos.indexOf(false);
  if (primeiroInvalido >= 0) { $(`#nome-${primeiroInvalido}`).focus(); return; }
  const resultado = carrinho.adicionar({ variacao: estado.variacao, fonte: estado.fonte, nomes: estado.nomes, quantidade: estado.quantidade });
  if (!resultado.ok) { aviso.textContent = resultado.erro; aviso.hidden = false; return; }
  anunciar('Kit adicionado ao carrinho.');
  estado.nomes = [''];
  estado.quantidade = 1;
  $('[data-qtd-valor]').textContent = '1';
  montarNomes();
  atualizarPrevia();
  abrirGaveta();
});

/* ---------- Herói e galeria ---------- */
function montarHeroi() {
  $$('[data-lapis]').forEach((alvo) => {
    try { alvo.replaceChildren(desenharLapis(JSON.parse(alvo.dataset.lapis))); } catch { /* decorativo */ }
  });
}

function montarGaleria() {
  $('[data-galeria]').replaceChildren(...FOTOS.galeria.map((src, i) => el('figure', {},
    el('img', { src, alt: `Foto ${i + 1} do kit de etiquetas para lápis`, loading: 'lazy', width: 600, height: 600 }))));
}

montarModelos();
montarOpcoes();
montarNomes();
montarGaleria();
// As fontes das etiquetas precisam estar carregadas para medir e centralizar o texto da prévia.
document.fonts.load('40px "Cookie"').then(() => document.fonts.load('40px "Bebas Neue"')).finally(() => { montarHeroi(); atualizarPrevia(); });
montarHeroi();
atualizarPrevia();

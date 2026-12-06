// /obrigado (volta do Mercado Pago) e /pedido (acompanhar pelo código).
import '../styles/acompanhar.css';
import { formatarBRL } from '../../functions/_lib/catalog.js';
import { codigoValido } from '../../functions/_lib/codigo.js';
import { linkWhatsApp } from '../config.js';
import { api } from '../lib/api.js';
import { ler } from '../lib/armazenamento.js';
import * as carrinho from '../lib/carrinho.js';
import { montarTopo, montarRodape } from '../lib/comum.js';
import { $, el } from '../lib/dom.js';

montarTopo({ links: false });
montarRodape();

const modo = document.body.dataset.modo;
const alvo = $('[data-acompanhar]');
const busca = new URLSearchParams(location.search);
const codigoUrl = (busca.get('pedido') || busca.get('codigo') || '').trim().toUpperCase();
let tentativas = 0;
let temporizador = 0;

const ETAPAS = [
  ['aguardando_pagamento', 'Pedido feito'],
  ['pago', 'Pago'],
  ['em_producao', 'Em produção'],
  ['enviado', 'Enviado'],
];

function formularioBusca(mensagem) {
  const entrada = el('input', { id: 'codigo', name: 'codigo', placeholder: 'EL…', autocapitalize: 'characters', autocomplete: 'off', maxlength: 10, value: codigoUrl || ler('el_ultimo_pedido', '') || '' });
  const form = el('form', { class: 'cartao busca-pedido', onsubmit: (e) => {
    e.preventDefault();
    const codigo = entrada.value.trim().toUpperCase();
    if (!codigoValido(codigo)) { erroEl.textContent = 'O código tem 10 caracteres e começa com EL.'; entrada.focus(); return; }
    history.replaceState(null, '', `/pedido?codigo=${codigo}`);
    carregar(codigo);
  } },
  el('h1', {}, 'Acompanhar pedido'),
  el('p', {}, 'Digite o código do pedido que aparece no e-mail de confirmação.'),
  mensagem ? el('p', { class: 'aviso aviso-erro', role: 'alert' }, mensagem) : null,
  el('div', { class: 'campo' }, el('label', { for: 'codigo' }, 'Código do pedido'), entrada));
  const erroEl = el('div', { class: 'erro-campo', role: 'alert' });
  form.append(erroEl, el('button', { class: 'botao botao-escuro', type: 'submit' }, 'Ver pedido'));
  alvo.replaceChildren(form);
}

function linhaDoTempo(status) {
  const indice = ETAPAS.findIndex(([s]) => s === status);
  return el('ol', { class: 'linha-tempo', 'aria-label': 'Andamento do pedido' }, ETAPAS.map(([s, rotulo], i) =>
    el('li', { class: i < indice ? 'feito' : i === indice ? 'atual' : '', 'aria-current': i === indice ? 'step' : false }, el('span', { class: 'bolinha' }, i < indice ? '✓' : String(i + 1)), rotulo)));
}

function mensagemPrincipal(p) {
  switch (p.status) {
    case 'aguardando_pagamento': return modo === 'obrigado'
      ? ['Estamos aguardando a confirmação do pagamento', 'Pix costuma confirmar em segundos e cartão em poucos minutos. Esta página se atualiza sozinha.']
      : ['Aguardando pagamento', 'Assim que o pagamento for confirmado, o pedido entra em produção.'];
    case 'pago': return [`Pagamento confirmado${p.primeiroNome ? `, ${p.primeiroNome}` : ''}! 🎉`, 'Seu pedido já está na fila de produção. Em até 3 dias úteis ele sai daqui.'];
    case 'em_producao': return ['Suas etiquetas estão sendo produzidas', 'Estamos imprimindo e cortando o seu kit.'];
    case 'enviado': return ['Pedido enviado!', p.rastreio ? `Código de rastreio: ${p.rastreio}` : 'Seu pedido está a caminho.'];
    case 'pagamento_falhou': return ['O pagamento não foi aprovado', 'Nenhum valor foi cobrado. Você pode tentar de novo com outra forma de pagamento.'];
    case 'cancelado': return ['Pedido cancelado', 'Se você ainda quer as etiquetas, é só fazer um novo pedido.'];
    case 'reembolsado': return ['Pedido reembolsado', 'O valor foi devolvido pela mesma forma de pagamento.'];
    default: return [p.rotulo, ''];
  }
}

function desenhar(p) {
  const [titulo, texto] = mensagemPrincipal(p);
  const pago = ['pago', 'em_producao', 'enviado'].includes(p.status);
  if (pago && modo === 'obrigado') carrinho.esvaziar();
  const cabecalho = el('div', { class: `cartao status status-${p.status}` },
    el('p', { class: 'codigo' }, 'Pedido ', el('strong', {}, p.codigo)),
    el('h1', {}, titulo),
    texto ? el('p', { class: 'status-texto' }, texto) : null,
    ['aguardando_pagamento', 'pago', 'em_producao', 'enviado'].includes(p.status) ? linhaDoTempo(p.status) : null,
    p.status === 'enviado' && p.rastreio ? el('a', { class: 'botao', href: `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(p.rastreio)}`, target: '_blank', rel: 'noopener' }, 'Rastrear entrega') : null,
    p.urlCheckout ? el('a', { class: p.status === 'pagamento_falhou' ? 'botao' : 'botao botao-claro', href: p.urlCheckout }, p.status === 'pagamento_falhou' ? 'Tentar pagar de novo' : 'Voltar para o pagamento') : null,
    p.status === 'cancelado' ? el('a', { class: 'botao', href: '/checkout' }, 'Fazer o pedido de novo') : null);
  const kits = el('div', { class: 'cartao detalhes' },
    el('h2', {}, 'Itens do pedido'),
    ...p.kits.map((k) => el('div', { class: 'kit-linha' },
      el('strong', {}, `${k.quantidade}× Kit 150 · ${k.variacao}`),
      el('div', { class: 'nomes' }, k.nomes.map((n) => el('span', { class: 'chip-nome' }, n))))),
    el('dl', { class: 'resumo-valores' },
      el('div', {}, el('dt', {}, `Frete (${p.freteServico})`), el('dd', {}, formatarBRL(p.freteCentavos))),
      el('div', { class: 'total' }, el('dt', {}, 'Total'), el('dd', {}, formatarBRL(p.totalCentavos)))),
    el('p', { class: 'ajuda' }, 'Algum nome errado? ', el('a', { href: linkWhatsApp(`Olá! Sobre o pedido ${p.codigo}: `), target: '_blank', rel: 'noopener' }, 'Fale com a gente no WhatsApp'), ' o quanto antes.'));
  alvo.replaceChildren(el('div', { class: 'acompanhar-grade' }, cabecalho, kits));
  if (modo === 'obrigado' && p.status === 'aguardando_pagamento' && tentativas < 60) {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => carregar(p.codigo, true), tentativas < 12 ? 5000 : 15000);
  }
}

async function carregar(codigo, silencioso = false) {
  tentativas++;
  if (!silencioso) alvo.replaceChildren(el('p', { class: 'carregando cartao' }, 'Buscando o pedido…'));
  try {
    desenhar(await api(`/api/pedidos/${encodeURIComponent(codigo)}/status`));
  } catch (falha) {
    if (silencioso) { temporizador = setTimeout(() => carregar(codigo, true), 15000); return; }
    formularioBusca(falha.status === 404 ? 'Não encontramos esse pedido. Confira o código.' : falha.message);
  }
}

if (codigoValido(codigoUrl)) carregar(codigoUrl);
else if (modo === 'obrigado' && codigoValido(ler('el_ultimo_pedido', ''))) carregar(ler('el_ultimo_pedido', ''));
else formularioBusca();

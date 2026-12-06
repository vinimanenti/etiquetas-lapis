// Painel de pedidos (/admin): login, lista por status, detalhe, produção/envio e CSV da aba Lápis.
import '../styles/admin.css';
import { formatarBRL } from '../../functions/_lib/catalog.js';
import { api } from '../lib/api.js';
import { montarTopo } from '../lib/comum.js';
import { $, $$, el, toast } from '../lib/dom.js';

montarTopo({ comCarrinho: false, links: false });
const raiz = $('[data-painel]');
const estado = { status: 'pago', pedidos: [], contagem: {}, rotulos: {}, selecionados: new Set(), aberto: null };
const ORDEM = ['pago', 'em_producao', 'aguardando_pagamento', 'enviado', 'pagamento_falhou', 'cancelado', 'reembolsado'];
const data = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const METODOS = { pix: 'Pix', credit_card: 'Cartão de crédito', debit_card: 'Cartão de débito', boleto: 'Boleto', account_money: 'Saldo Mercado Pago' };

/* ---------- Login ---------- */
function telaLogin(mensagem = '') {
  const senha = el('input', { id: 'senha', type: 'password', autocomplete: 'current-password', required: true });
  const aviso = el('p', { class: 'aviso aviso-erro', role: 'alert', hidden: !mensagem }, mensagem);
  raiz.replaceChildren(el('form', { class: 'cartao login', onsubmit: async (e) => {
    e.preventDefault();
    aviso.hidden = true;
    try {
      await api('/api/admin/login', { metodo: 'POST', corpo: { senha: senha.value } });
      carregarLista();
    } catch (falha) { aviso.textContent = falha.message; aviso.hidden = false; senha.select(); }
  } },
  el('h1', {}, 'Painel de pedidos'),
  el('div', { class: 'campo' }, el('label', { for: 'senha' }, 'Senha'), senha),
  aviso,
  el('button', { class: 'botao botao-escuro botao-bloco', type: 'submit' }, 'Entrar')));
  senha.focus();
}

async function sair() {
  await api('/api/admin/sair', { metodo: 'POST' }).catch(() => {});
  telaLogin();
}

/* ---------- Lista ---------- */
async function carregarLista() {
  try {
    const dados = await api(`/api/admin/pedidos?status=${estado.status}`);
    Object.assign(estado, { pedidos: dados.pedidos, contagem: dados.contagem, rotulos: dados.rotulos });
    estado.selecionados = new Set([...estado.selecionados].filter((c) => dados.pedidos.some((p) => p.codigo === c)));
    desenharLista();
  } catch (falha) {
    if (falha.status === 401) telaLogin(); else toast(falha.message, 'erro');
  }
}

function desenharLista() {
  const abas = el('div', { class: 'abas', role: 'tablist' }, ORDEM.map((s) => el('button', {
    type: 'button', role: 'tab', class: 'aba', 'aria-selected': String(s === estado.status),
    onclick: () => { estado.status = s; estado.selecionados.clear(); carregarLista(); },
  }, estado.rotulos[s] || s, el('span', { class: 'contador' }, String(estado.contagem[s] || 0)))));

  const todos = el('input', { type: 'checkbox', 'aria-label': 'Selecionar todos', checked: estado.pedidos.length > 0 && estado.selecionados.size === estado.pedidos.length,
    onchange: (e) => { estado.selecionados = new Set(e.target.checked ? estado.pedidos.map((p) => p.codigo) : []); desenharLista(); } });

  const linhas = estado.pedidos.map((p) => el('tr', { class: estado.aberto === p.codigo ? 'aberta' : '' },
    el('td', {}, el('input', { type: 'checkbox', 'aria-label': `Selecionar ${p.codigo}`, checked: estado.selecionados.has(p.codigo),
      onchange: (e) => { e.target.checked ? estado.selecionados.add(p.codigo) : estado.selecionados.delete(p.codigo); desenharAcoes(); } })),
    el('td', {}, el('button', { type: 'button', class: 'link-codigo', onclick: () => abrirPedido(p.codigo) }, p.codigo)),
    el('td', {}, p.cliente_nome, el('div', { class: 'ajuda' }, `${p.cidade}/${p.uf}`)),
    el('td', { class: 'num' }, String(p.kits)),
    el('td', { class: 'num' }, formatarBRL(p.total_centavos)),
    el('td', {}, METODOS[p.pagamento_metodo] || '—', p.pagamento_status === 'divergente' ? el('div', { class: 'tag-alerta' }, 'valor divergente') : null),
    el('td', {}, data(p.pago_em || p.criado_em)),
    el('td', {}, p.rastreio || '')));

  const tabela = estado.pedidos.length
    ? el('div', { class: 'tabela-rolagem cartao' }, el('table', {},
        el('thead', {}, el('tr', {}, el('th', {}, todos), ...['Pedido', 'Cliente', 'Kits', 'Total', 'Pagamento', estado.status === 'aguardando_pagamento' ? 'Criado' : 'Pago em', 'Rastreio'].map((t) => el('th', {}, t)))),
        el('tbody', {}, linhas)))
    : el('p', { class: 'cartao vazio' }, 'Nenhum pedido aqui.');

  raiz.replaceChildren(
    el('div', { class: 'painel-topo' },
      el('h1', {}, 'Pedidos'),
      el('div', { class: 'painel-botoes' },
        el('button', { type: 'button', class: 'botao botao-claro', onclick: diagnostico }, 'Diagnóstico'),
        el('button', { type: 'button', class: 'botao botao-claro', onclick: carregarLista }, 'Atualizar'),
        el('button', { type: 'button', class: 'botao-texto', onclick: sair }, 'Sair'))),
    abas,
    el('div', { class: 'acoes', 'data-acoes': '' }),
    el('div', { class: 'painel-grade' }, tabela, el('aside', { class: 'detalhe', 'data-detalhe': '', hidden: !estado.aberto })));
  desenharAcoes();
  if (estado.aberto) abrirPedido(estado.aberto);
}

function desenharAcoes() {
  const caixa = $('[data-acoes]');
  if (!caixa) return;
  const n = estado.selecionados.size;
  const url = n ? `/api/admin/exportar?codigos=${[...estado.selecionados].join(',')}` : `/api/admin/exportar?status=${estado.status}`;
  caixa.replaceChildren(...[
    el('a', { class: 'botao', href: url, download: '' }, n ? `Baixar CSV da aba Lápis (${n} selecionados)` : `Baixar CSV da aba Lápis (${estado.rotulos[estado.status] || estado.status})`),
    estado.status === 'pago' && n ? el('button', { type: 'button', class: 'botao botao-claro', onclick: producaoEmLote }, `Marcar ${n} como em produção`) : null,
    el('span', { class: 'ajuda' }, 'Colunas ID, Nome_1, Nome_2, Nome_3 — importe na aba Lápis do Sticker Studio.')].filter(Boolean));
}

async function producaoEmLote() {
  const codigos = [...estado.selecionados];
  let ok = 0;
  for (const codigo of codigos) {
    try { await api(`/api/admin/pedidos/${codigo}`, { metodo: 'POST', corpo: { acao: 'producao' } }); ok++; } catch { /* segue */ }
  }
  toast(`${ok} de ${codigos.length} pedidos em produção.`);
  estado.selecionados.clear();
  carregarLista();
}

/* ---------- Detalhe ---------- */
async function abrirPedido(codigo) {
  estado.aberto = codigo;
  $$('tbody tr').forEach((tr) => tr.classList.toggle('aberta', tr.querySelector('.link-codigo')?.textContent === codigo));
  const caixa = $('[data-detalhe]');
  caixa.hidden = false;
  caixa.replaceChildren(el('p', { class: 'cartao' }, 'Carregando…'));
  try {
    desenharDetalhe(await api(`/api/admin/pedidos/${codigo}`));
  } catch (falha) {
    if (falha.status === 401) telaLogin(); else caixa.replaceChildren(el('p', { class: 'aviso aviso-erro' }, falha.message));
  }
}

function desenharDetalhe({ pedido: p, kits }) {
  const caixa = $('[data-detalhe]');
  const acao = async (corpo, mensagem) => {
    try { desenharDetalhe(await api(`/api/admin/pedidos/${p.codigo}`, { metodo: 'POST', corpo })); toast(mensagem); carregarLista(); }
    catch (falha) { toast(falha.message, 'erro'); }
  };
  const rastreio = el('input', { id: 'rastreio', placeholder: 'Código de rastreio', value: p.rastreio || '', autocapitalize: 'characters' });
  caixa.replaceChildren(el('div', { class: 'cartao detalhe-cartao' },
    el('div', { class: 'detalhe-topo' },
      el('div', {}, el('span', { class: 'ajuda' }, 'Pedido'), el('h2', {}, p.codigo)),
      el('button', { type: 'button', class: 'fechar', 'aria-label': 'Fechar detalhe', onclick: () => { estado.aberto = null; caixa.hidden = true; $$('tbody tr').forEach((tr) => tr.classList.remove('aberta')); } }, '×')),
    el('p', {}, el('span', { class: `tag tag-${p.status}` }, p.rotulo), ' ', p.pagamento_status === 'divergente' ? el('span', { class: 'tag-alerta' }, 'valor pago diferente do total — confira no Mercado Pago') : null),
    el('h3', {}, 'Etiquetas'),
    ...kits.map((k) => el('div', { class: 'kit' },
      el('strong', {}, `${k.quantidade}× ${k.variacao_nome} · fonte ${k.fonte === 'bastao' ? 'Bastão (Bebas)' : 'Cursiva (Cookie)'}`),
      el('ol', {}, [k.nome_1, k.nome_2, k.nome_3].filter(Boolean).map((n) => el('li', {}, n))))),
    el('h3', {}, 'Cliente'),
    el('p', {}, p.cliente_nome, el('br'), p.cliente_email, el('br'), `Tel. ${p.cliente_telefone} · CPF ${p.cliente_cpf}`),
    el('h3', {}, 'Entrega'),
    el('p', {}, `${p.logradouro}, ${p.numero}${p.complemento ? ` — ${p.complemento}` : ''}`, el('br'), `${p.bairro} · ${p.cidade}/${p.uf} · CEP ${p.cep}`, el('br'),
      `${p.frete_servico}${p.frete_transportadora ? ` (${p.frete_transportadora})` : ''} · ${formatarBRL(p.frete_centavos)} · até ${p.frete_prazo_dias} dias úteis`),
    el('h3', {}, 'Valores'),
    el('p', {}, `Produtos ${formatarBRL(p.subtotal_centavos)} + frete ${formatarBRL(p.frete_centavos)} = `, el('strong', {}, formatarBRL(p.total_centavos)), el('br'),
      `Pagamento: ${METODOS[p.pagamento_metodo] || '—'} · Mercado Pago (preferência ${p.pagamento_ref || '—'})`),
    el('p', { class: 'ajuda' }, `Criado ${data(p.criado_em)} · Pago ${data(p.pago_em)} · Produção ${data(p.producao_em)} · Enviado ${data(p.enviado_em)}`),
    el('div', { class: 'detalhe-acoes' },
      p.status === 'pago' ? el('button', { type: 'button', class: 'botao', onclick: () => acao({ acao: 'producao' }, 'Pedido em produção.') }, 'Marcar em produção') : null,
      ['pago', 'em_producao', 'enviado'].includes(p.status) ? el('div', { class: 'linha-rastreio' }, rastreio,
        el('button', { type: 'button', class: 'botao botao-escuro', onclick: () => acao({ acao: 'enviado', rastreio: rastreio.value }, 'Pedido marcado como enviado.') }, p.status === 'enviado' ? 'Atualizar rastreio' : 'Marcar enviado')) : null,
      ['aguardando_pagamento', 'pagamento_falhou'].includes(p.status) || p.pagamento_status === 'divergente'
        ? el('button', { type: 'button', class: 'botao botao-claro', onclick: () => acao({ acao: 'sincronizar' }, 'Situação consultada no Mercado Pago.') }, 'Consultar Mercado Pago') : null,
      el('a', { class: 'botao-texto', href: `/api/admin/exportar?codigos=${p.codigo}`, download: '' }, 'CSV deste pedido'))));
}

/* ---------- Diagnóstico ---------- */
async function diagnostico() {
  raiz.replaceChildren(el('p', { class: 'cartao vazio' }, 'Testando a configuração…'));
  try {
    const d = await api('/api/admin/diagnostico');
    const linha = (rotulo, t) => el('div', { class: `diag ${t.ok ? 'diag-ok' : 'diag-erro'}` }, el('strong', {}, `${t.ok ? '✓' : '✗'} ${rotulo}`), el('span', {}, t.mensagem));
    raiz.replaceChildren(
      el('div', { class: 'painel-topo' }, el('h1', {}, 'Diagnóstico'),
        el('div', { class: 'painel-botoes' },
          el('button', { type: 'button', class: 'botao botao-claro', onclick: diagnostico }, 'Testar de novo'),
          el('button', { type: 'button', class: 'botao', onclick: carregarLista }, 'Voltar aos pedidos'))),
      el('div', { class: 'cartao diag-caixa' },
        linha('Banco de dados', d.testes.banco),
        linha('Mercado Pago', d.testes.mercadoPago),
        linha('Frenet', d.testes.frenet)),
      el('div', { class: 'cartao diag-caixa' }, el('h2', {}, 'Configuração'),
        el('dl', { class: 'diag-config' }, Object.entries(d.configuracao).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, typeof v === 'object' ? JSON.stringify(v) : String(v))]))));
  } catch (falha) {
    if (falha.status === 401) telaLogin(); else toast(falha.message, 'erro');
  }
}

/* ---------- Início ---------- */
api('/api/admin/sessao').then(carregarLista).catch(() => telaLogin());

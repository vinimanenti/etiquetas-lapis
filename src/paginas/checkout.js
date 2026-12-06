// Checkout: dados, endereço (ViaCEP), frete (Frenet via /api/frete) e criação do pagamento no Mercado Pago.
import '../styles/checkout.css';
import { etiquetasPorNome, formatarBRL } from '../../functions/_lib/catalog.js';
import { UFS, soDigitos, validarCliente, validarEndereco } from '../../functions/_lib/validation.js';
import { api } from '../lib/api.js';
import { ler, gravar } from '../lib/armazenamento.js';
import * as carrinho from '../lib/carrinho.js';
import { montarTopo, montarRodape } from '../lib/comum.js';
import { $, $$, el } from '../lib/dom.js';

montarTopo({ links: false });
montarRodape();

const CHAVE_RASCUNHO = 'el_checkout_v1';
const form = $('[data-form]');
const campos = ['nome', 'email', 'cpf', 'telefone', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];
let opcoesFrete = [];
let freteEscolhido = null;
let ultimoCepCotado = '';
let enviando = false;

$('#uf').append(...UFS.map((uf) => el('option', { value: uf }, uf)));

/* ---------- Máscaras ---------- */
const mascaras = {
  cpf: (v) => soDigitos(v).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'),
  telefone: (v) => {
    const d = soDigitos(v).slice(0, 11);
    if (d.length <= 2) return d.length ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  },
  cep: (v) => soDigitos(v).slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2'),
};
for (const [nome, fn] of Object.entries(mascaras)) {
  $(`#${nome}`).addEventListener('input', (e) => { e.target.value = fn(e.target.value); });
}

/* ---------- Rascunho (para não perder o que já foi digitado) ---------- */
const rascunho = ler(CHAVE_RASCUNHO, {});
for (const campo of campos) if (typeof rascunho[campo] === 'string') $(`#${campo}`).value = rascunho[campo];
form.addEventListener('input', () => {
  const dados = {};
  for (const campo of campos) dados[campo] = $(`#${campo}`).value;
  gravar(CHAVE_RASCUNHO, dados);
});

/* ---------- Resumo ---------- */
function desenharResumo() {
  const itens = carrinho.obterItens();
  $('[data-vazio]').hidden = itens.length > 0;
  $('[data-conteudo]').hidden = itens.length === 0;
  $('[data-resumo-itens]').replaceChildren(...itens.map((item) => {
    const { variacao, fonte } = carrinho.descreverItem(item);
    return el('div', { class: 'resumo-item' },
      el('div', {},
        el('strong', {}, `${item.quantidade}× Kit 150 · ${variacao.nome}`),
        el('div', { class: 'ajuda' }, `${fonte.nome} · ${etiquetasPorNome(item.nomes.length)} por nome`),
        el('div', { class: 'nomes' }, item.nomes.map((n) => el('span', { class: 'chip-nome' }, n)))),
      el('span', { class: 'preco' }, formatarBRL(variacao.precoCentavos * item.quantidade)));
  }));
  const subtotal = carrinho.subtotal();
  $('[data-subtotal]').textContent = formatarBRL(subtotal);
  $('[data-frete-valor]').textContent = freteEscolhido ? (freteEscolhido.precoCentavos ? formatarBRL(freteEscolhido.precoCentavos) : 'Grátis') : '—';
  $('[data-total]').textContent = formatarBRL(subtotal + (freteEscolhido?.precoCentavos || 0));
  $('[data-prazo]').textContent = freteEscolhido ? `Chega em até ${freteEscolhido.prazoTotalDias} dias úteis (produção + entrega).` : '';
}
carrinho.aoMudar(() => { ultimoCepCotado = ''; desenharResumo(); cotarSePronto(); });

/* ---------- CEP → endereço ---------- */
async function buscarEndereco(cep) {
  try {
    const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
    const dados = await resposta.json();
    if (dados.erro) { mostrarErro('cep', 'CEP não encontrado. Confira os números.'); return; }
    mostrarErro('cep', '');
    const preencher = (id, valor) => { if (valor && !$(`#${id}`).value.trim()) $(`#${id}`).value = valor; };
    preencher('logradouro', dados.logradouro);
    preencher('bairro', dados.bairro);
    $('#cidade').value = dados.localidade || $('#cidade').value;
    $('#uf').value = dados.uf || $('#uf').value;
    form.dispatchEvent(new Event('input'));
    if (!$('#logradouro').value.trim()) $('#logradouro').focus();
    else if (!$('#numero').value.trim()) $('#numero').focus();
  } catch {
    // Sem ViaCEP o cliente preenche à mão; o frete continua funcionando.
  }
}

$('#cep').addEventListener('input', () => {
  const cep = soDigitos($('#cep').value);
  if (cep.length === 8 && cep !== ultimoCepCotado) { buscarEndereco(cep); cotarSePronto(); }
});

/* ---------- Frete ---------- */
async function cotarSePronto() {
  const cep = soDigitos($('#cep').value);
  if (cep.length !== 8 || !carrinho.totalKits() || cep === ultimoCepCotado) return;
  ultimoCepCotado = cep;
  freteEscolhido = null;
  desenharResumo();
  const caixa = $('[data-fretes]');
  caixa.replaceChildren(el('p', { class: 'carregando' }, 'Calculando o frete…'));
  try {
    const { opcoes } = await api('/api/frete', { metodo: 'POST', corpo: { cep, itens: carrinho.paraApi() } });
    if (cep !== soDigitos($('#cep').value)) return; // CEP mudou no meio do caminho
    opcoesFrete = opcoes;
    desenharFretes();
  } catch (falha) {
    ultimoCepCotado = '';
    caixa.replaceChildren(el('p', { class: 'aviso aviso-erro' }, falha.message), el('button', { type: 'button', class: 'botao-texto', onclick: cotarSePronto }, 'Tentar de novo'));
  }
}

function desenharFretes() {
  const caixa = $('[data-fretes]');
  const titulo = el('p', { class: 'rotulo', id: 'fretes-titulo' }, 'Escolha a entrega');
  const grupo = el('div', { class: 'opcoes-frete', role: 'radiogroup', 'aria-labelledby': 'fretes-titulo' });
  opcoesFrete.forEach((opcao, i) => {
    const id = `frete-${i}`;
    grupo.append(el('div', { class: 'opcao opcao-frete' },
      el('input', { type: 'radio', name: 'frete', id, value: opcao.codigo, checked: i === 0, onchange: () => { freteEscolhido = opcao; mostrarErro('frete', ''); desenharResumo(); } }),
      el('label', { for: id },
        el('span', { class: 'frete-nome' }, el('strong', {}, opcao.servico), opcao.transportadora ? el('small', {}, opcao.transportadora) : null),
        el('span', { class: 'frete-prazo' }, `até ${opcao.prazoTotalDias} dias úteis`),
        el('strong', { class: 'preco' }, opcao.precoCentavos ? formatarBRL(opcao.precoCentavos) : 'Grátis'))));
  });
  freteEscolhido = opcoesFrete[0] || null;
  caixa.replaceChildren(titulo, grupo, el('p', { class: 'ajuda' }, 'O prazo já inclui os 3 dias úteis de produção.'), el('div', { class: 'erro-campo', 'data-erro': 'frete' }));
  desenharResumo();
}

/* ---------- Erros ---------- */
function mostrarErro(campo, mensagem) {
  const alvo = $(`[data-erro="${campo}"]`);
  if (alvo) alvo.textContent = mensagem;
  const entrada = $(`#${campo}`);
  if (entrada) entrada.setAttribute('aria-invalid', String(Boolean(mensagem)));
}

const MAPA_ERROS = [
  [/nome e sobrenome/i, 'nome'], [/e-mail/i, 'email'], [/CPF/i, 'cpf'], [/telefone/i, 'telefone'],
  [/CEP/i, 'cep'], [/rua/i, 'logradouro'], [/número/i, 'numero'], [/bairro/i, 'bairro'], [/cidade/i, 'cidade'], [/UF/i, 'uf'],
];

function validarTudo() {
  $$('[data-erro]').forEach((e) => { e.textContent = ''; });
  $$('[aria-invalid="true"]').forEach((e) => e.setAttribute('aria-invalid', 'false'));
  const valores = Object.fromEntries(campos.map((c) => [c, $(`#${c}`).value]));
  const cliente = validarCliente(valores);
  const endereco = validarEndereco(valores);
  const erros = [...cliente.erros, ...endereco.erros];
  for (const mensagem of erros) {
    const campo = MAPA_ERROS.find(([re]) => re.test(mensagem))?.[1];
    if (campo) mostrarErro(campo, mensagem);
  }
  if (!freteEscolhido) { erros.push('Escolha uma opção de frete.'); mostrarErro('frete', soDigitos(valores.cep).length === 8 ? 'Escolha uma opção de entrega.' : 'Digite o CEP para calcular o frete.'); }
  if (!$('#confere').checked) { erros.push('Confirme os nomes.'); mostrarErro('confere', 'Marque para confirmar que conferiu os nomes.'); }
  const primeiro = $('[aria-invalid="true"]') || (!$('#confere').checked ? $('#confere') : null);
  return { ok: erros.length === 0, primeiro, cliente: cliente.cliente, endereco: endereco.endereco };
}

/* ---------- Envio ---------- */
form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  if (enviando) return;
  const aviso = $('[data-erro-geral]');
  aviso.hidden = true;
  const validacao = validarTudo();
  if (!validacao.ok) {
    (validacao.primeiro || $('[data-fretes]'))?.focus?.();
    (validacao.primeiro || $('[data-fretes]'))?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  enviando = true;
  const botao = $('[data-pagar]');
  botao.disabled = true;
  botao.textContent = 'Abrindo o pagamento…';
  try {
    const resposta = await api('/api/pedidos', {
      metodo: 'POST',
      corpo: { itens: carrinho.paraApi(), cliente: validacao.cliente, endereco: validacao.endereco, frete: { codigo: freteEscolhido.codigo } },
    });
    gravar('el_ultimo_pedido', resposta.codigo);
    window.location.assign(resposta.urlCheckout);
  } catch (falha) {
    aviso.textContent = falha.message;
    aviso.hidden = false;
    if (falha.dados?.refazerFrete) { ultimoCepCotado = ''; cotarSePronto(); }
    enviando = false;
    botao.disabled = false;
    botao.textContent = 'Ir para o pagamento';
  }
});

desenharResumo();
if (soDigitos($('#cep').value).length === 8) cotarSePronto();

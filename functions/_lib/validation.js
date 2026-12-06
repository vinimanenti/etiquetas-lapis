// Validações compartilhadas (servidor é a autoridade; o front reutiliza para dar retorno rápido).
import { LIMITES, buscarVariacao, buscarFonte, totalDeKits } from './catalog.js';

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

export const soDigitos = (valor) => String(valor ?? '').replace(/\D/g, '');

/** Valida CPF pelos dois dígitos verificadores. Aceita com ou sem pontuação. */
export function validarCPF(valor) {
  const cpf = soDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  for (let posicao = 9; posicao <= 10; posicao++) {
    let soma = 0;
    for (let i = 0; i < posicao; i++) soma += Number(cpf[i]) * (posicao + 1 - i);
    const digito = ((soma * 10) % 11) % 10;
    if (digito !== Number(cpf[posicao])) return false;
  }
  return true;
}

export function validarCEP(valor) {
  return /^\d{8}$/.test(soDigitos(valor)) && String(valor).trim().length <= 10;
}

export function validarEmail(valor) {
  return typeof valor === 'string' && valor.length <= 120 && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(valor.trim());
}

/** Telefone brasileiro com DDD: 10 (fixo) ou 11 dígitos (celular). */
export function validarTelefone(valor) {
  const tel = soDigitos(valor);
  return /^[1-9]\d(9\d{8}|[2-5]\d{7})$/.test(tel);
}

// Letras latinas (com acentos), números, espaço e pontuação simples.
// É o que as fontes Cookie e Bebas Neue conseguem imprimir.
const NOME_PERMITIDO = /^[\p{Script=Latin}\p{M}\p{N} .'’&!-]+$/u;

/**
 * Normaliza e valida um nome de etiqueta.
 * Retorna { ok: true, nome } ou { ok: false, erro }.
 */
export function validarNomeEtiqueta(valor) {
  if (typeof valor !== 'string') return { ok: false, erro: 'Nome inválido.' };
  const nome = valor.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!nome) return { ok: false, erro: 'Informe o nome.' };
  if ([...nome].length > LIMITES.caracteresPorNome) {
    return { ok: false, erro: `Cada nome pode ter até ${LIMITES.caracteresPorNome} caracteres.` };
  }
  if (!NOME_PERMITIDO.test(nome) || !/[\p{L}\p{N}]/u.test(nome)) {
    return { ok: false, erro: 'Use apenas letras, números e pontuação simples no nome.' };
  }
  return { ok: true, nome };
}

// Texto livre de uma linha (endereço, nome do cliente): sem caracteres de controle nem < >.
function textoSimples(valor, { min = 1, max = 120 } = {}) {
  if (typeof valor !== 'string') return null;
  const texto = valor.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (texto.length < min || texto.length > max) return null;
  if (/[\u0000-\u001f\u007f<>]/.test(texto)) return null;
  return texto;
}

/** Valida os itens do carrinho. Retorna { ok, erros, itens } com itens normalizados. */
export function validarItens(entrada) {
  const erros = [];
  if (!Array.isArray(entrada) || entrada.length === 0) return { ok: false, erros: ['O carrinho está vazio.'], itens: [] };
  if (entrada.length > LIMITES.kitsPorPedido) return { ok: false, erros: [`O pedido pode ter no máximo ${LIMITES.kitsPorPedido} kits.`], itens: [] };

  const itens = [];
  entrada.forEach((bruto, indice) => {
    const rotulo = `Kit ${indice + 1}`;
    if (!bruto || typeof bruto !== 'object') { erros.push(`${rotulo}: item inválido.`); return; }
    const variacao = buscarVariacao(bruto.variacao);
    const fonte = buscarFonte(bruto.fonte);
    const quantidade = bruto.quantidade === undefined ? 1 : bruto.quantidade;
    if (!variacao) erros.push(`${rotulo}: escolha uma variação válida.`);
    if (!fonte) erros.push(`${rotulo}: escolha uma fonte válida.`);
    if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > LIMITES.kitsPorPedido) erros.push(`${rotulo}: quantidade inválida.`);
    if (!Array.isArray(bruto.nomes) || bruto.nomes.length < 1 || bruto.nomes.length > LIMITES.nomesPorKit) {
      erros.push(`${rotulo}: informe de 1 a ${LIMITES.nomesPorKit} nomes.`);
      return;
    }
    const nomes = [];
    for (const nomeBruto of bruto.nomes) {
      const resultado = validarNomeEtiqueta(nomeBruto);
      if (!resultado.ok) erros.push(`${rotulo}: ${resultado.erro}`);
      else nomes.push(resultado.nome);
    }
    if (variacao && fonte && nomes.length === bruto.nomes.length && Number.isInteger(quantidade)) {
      itens.push({ variacao: variacao.id, fonte: fonte.id, nomes, quantidade });
    }
  });

  if (!erros.length) {
    const kits = totalDeKits(itens);
    if (kits < 1 || kits > LIMITES.kitsPorPedido) erros.push(`O pedido pode ter de 1 a ${LIMITES.kitsPorPedido} kits.`);
  }
  return { ok: erros.length === 0, erros, itens: erros.length ? [] : itens };
}

/** Itens só para cotação de frete (variação + quantidade, sem nomes). */
export function validarItensParaFrete(entrada) {
  if (!Array.isArray(entrada) || entrada.length === 0 || entrada.length > LIMITES.kitsPorPedido) return null;
  const itens = [];
  for (const bruto of entrada) {
    if (!bruto || typeof bruto !== 'object' || !buscarVariacao(bruto.variacao)) return null;
    const quantidade = bruto.quantidade === undefined ? 1 : bruto.quantidade;
    if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > LIMITES.kitsPorPedido) return null;
    itens.push({ variacao: bruto.variacao, quantidade });
  }
  const kits = totalDeKits(itens);
  return kits >= 1 && kits <= LIMITES.kitsPorPedido ? itens : null;
}

export function validarCliente(entrada) {
  const erros = [];
  const bruto = entrada && typeof entrada === 'object' ? entrada : {};
  const nome = textoSimples(bruto.nome, { min: 5, max: 80 });
  if (!nome || !/\s/.test(nome)) erros.push('Informe nome e sobrenome.');
  const email = typeof bruto.email === 'string' ? bruto.email.trim().toLowerCase() : '';
  if (!validarEmail(email)) erros.push('Informe um e-mail válido.');
  if (!validarCPF(bruto.cpf)) erros.push('CPF inválido.');
  if (!validarTelefone(bruto.telefone)) erros.push('Informe um telefone com DDD.');
  return { ok: !erros.length, erros, cliente: erros.length ? null : { nome, email, cpf: soDigitos(bruto.cpf), telefone: soDigitos(bruto.telefone) } };
}

export function validarEndereco(entrada) {
  const erros = [];
  const bruto = entrada && typeof entrada === 'object' ? entrada : {};
  if (!validarCEP(bruto.cep)) erros.push('CEP inválido.');
  const logradouro = textoSimples(bruto.logradouro, { min: 2, max: 120 });
  if (!logradouro) erros.push('Informe a rua.');
  const numero = textoSimples(bruto.numero, { min: 1, max: 12 });
  if (!numero) erros.push('Informe o número (ou S/N).');
  const complementoBruto = bruto.complemento === undefined || bruto.complemento === null ? '' : bruto.complemento;
  const complemento = complementoBruto === '' ? '' : textoSimples(complementoBruto, { min: 1, max: 60 });
  if (complemento === null) erros.push('Complemento inválido.');
  const bairro = textoSimples(bruto.bairro, { min: 2, max: 80 });
  if (!bairro) erros.push('Informe o bairro.');
  const cidade = textoSimples(bruto.cidade, { min: 2, max: 80 });
  if (!cidade) erros.push('Informe a cidade.');
  const uf = typeof bruto.uf === 'string' ? bruto.uf.trim().toUpperCase() : '';
  if (!UFS.includes(uf)) erros.push('Informe o estado (UF).');
  return {
    ok: !erros.length,
    erros,
    endereco: erros.length ? null : { cep: soDigitos(bruto.cep), logradouro, numero, complemento, bairro, cidade, uf },
  };
}

/** Validação completa do corpo de POST /api/pedidos. */
export function validarPedido(corpo) {
  if (!corpo || typeof corpo !== 'object') return { ok: false, erros: ['Pedido inválido.'] };
  const itens = validarItens(corpo.itens);
  const cliente = validarCliente(corpo.cliente);
  const endereco = validarEndereco(corpo.endereco);
  const erros = [...itens.erros, ...cliente.erros, ...endereco.erros];
  const freteCodigo = corpo.frete && typeof corpo.frete === 'object' ? String(corpo.frete.codigo ?? '').trim() : '';
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(freteCodigo)) erros.push('Escolha uma opção de frete.');
  if (erros.length) return { ok: false, erros };
  return { ok: true, erros: [], dados: { itens: itens.itens, cliente: cliente.cliente, endereco: endereco.endereco, freteCodigo } };
}

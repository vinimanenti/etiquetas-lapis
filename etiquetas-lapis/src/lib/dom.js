// Atalhos de DOM. Todo texto vindo do usuário entra por textContent (nunca innerHTML).
export const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
export const $$ = (seletor, raiz = document) => [...raiz.querySelectorAll(seletor)];

/** Cria um elemento: el('div', { class: 'x', onclick: fn }, 'texto', filho) */
export function el(tag, atributos = {}, ...filhos) {
  const elemento = document.createElement(tag);
  for (const [chave, valor] of Object.entries(atributos || {})) {
    if (valor === false || valor === null || valor === undefined) continue;
    if (chave.startsWith('on') && typeof valor === 'function') elemento.addEventListener(chave.slice(2), valor);
    else if (chave === 'class') elemento.className = valor;
    else if (chave === 'dataset') Object.assign(elemento.dataset, valor);
    else if (valor === true) elemento.setAttribute(chave, '');
    else elemento.setAttribute(chave, String(valor));
  }
  for (const filho of filhos.flat()) {
    if (filho === null || filho === undefined || filho === false) continue;
    elemento.append(filho instanceof Node ? filho : document.createTextNode(String(filho)));
  }
  return elemento;
}

export const svgEl = (tag, atributos = {}) => {
  const elemento = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [chave, valor] of Object.entries(atributos)) elemento.setAttribute(chave, String(valor));
  return elemento;
};

export function anunciar(texto) {
  let regiao = document.getElementById('anuncio-leitor');
  if (!regiao) {
    regiao = el('div', { id: 'anuncio-leitor', class: 'so-leitor', 'aria-live': 'polite' });
    document.body.append(regiao);
  }
  regiao.textContent = '';
  requestAnimationFrame(() => { regiao.textContent = texto; });
}

export function toast(texto, tipo = 'ok') {
  const aviso = el('div', { class: `toast toast-${tipo}`, role: 'status' }, texto);
  document.body.append(aviso);
  requestAnimationFrame(() => aviso.classList.add('visivel'));
  setTimeout(() => { aviso.classList.remove('visivel'); setTimeout(() => aviso.remove(), 400); }, 3200);
}

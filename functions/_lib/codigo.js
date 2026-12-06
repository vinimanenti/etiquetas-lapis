// Código do pedido: "EL" + 8 caracteres base32 sem ambíguos (sem 0, 1, I e O).
// Curto, legível, em maiúsculas — também é impresso como Code 128 na cartela.
export const ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const PREFIXO = 'EL';
export const PADRAO_CODIGO = /^EL[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;

export function gerarCodigo() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let codigo = PREFIXO;
  for (const byte of bytes) codigo += ALFABETO[byte & 31]; // 32 símbolos: sem viés
  return codigo;
}

export function codigoValido(valor) {
  return typeof valor === 'string' && PADRAO_CODIGO.test(valor);
}

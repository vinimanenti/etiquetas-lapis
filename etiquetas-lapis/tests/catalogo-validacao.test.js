import { describe, expect, it } from 'vitest';
import { calcularSubtotal, etiquetasPorNome, formatarBRL, parcelas } from '../functions/_lib/catalog.js';
import { codigoValido, gerarCodigo } from '../functions/_lib/codigo.js';
import { validarCPF, validarCliente, validarEndereco, validarItens, validarNomeEtiqueta, validarPedido, validarTelefone } from '../functions/_lib/validation.js';

describe('catálogo', () => {
  it('soma só pelos preços do catálogo, ignorando preço vindo de fora', () => {
    expect(calcularSubtotal([{ variacao: 'vinil-branco', quantidade: 1, precoCentavos: 1 }, { variacao: 'dtf-uv-preto', quantidade: 2 }])).toBe(2490 + 2 * 3990);
    expect(() => calcularSubtotal([{ variacao: 'inventada', quantidade: 1 }])).toThrow();
    expect(() => calcularSubtotal([])).toThrow();
  });
  it('divide 150 etiquetas entre os nomes', () => {
    expect([1, 2, 3].map(etiquetasPorNome)).toEqual([150, 75, 50]);
    expect(() => etiquetasPorNome(4)).toThrow();
  });
  it('parcela em até 4x sem juros respeitando a parcela mínima', () => {
    expect(parcelas(2490).map((p) => p.number)).toEqual([1, 2, 3, 4]);
    expect(parcelas(1200).map((p) => p.number)).toEqual([1, 2]);
    expect(parcelas(12110).every((p) => p.total === 12110)).toBe(true);
  });
  it('formata em reais', () => {
    expect(formatarBRL(2490)).toBe('R$ 24,90');
    expect(formatarBRL(123456)).toBe('R$ 1.234,56');
  });
  it('gera códigos de pedido válidos e sem caracteres ambíguos', () => {
    for (let i = 0; i < 200; i++) expect(codigoValido(gerarCodigo())).toBe(true);
    expect(codigoValido('EL0O1I2345')).toBe(false);
  });
});

describe('validação', () => {
  it('confere os dígitos do CPF', () => {
    expect(validarCPF('529.982.247-25')).toBe(true);
    expect(validarCPF('529.982.247-24')).toBe(false);
    expect(validarCPF('111.111.111-11')).toBe(false);
  });
  it('aceita celular e fixo com DDD', () => {
    expect(validarTelefone('(14) 99812-3456')).toBe(true);
    expect(validarTelefone('1434561234')).toBe(true);
    expect(validarTelefone('99812-3456')).toBe(false);
  });
  it('normaliza e limita os nomes das etiquetas', () => {
    expect(validarNomeEtiqueta('  Ana   Clara ')).toEqual({ ok: true, nome: 'Ana Clara' });
    expect(validarNomeEtiqueta("João D'Ávila").ok).toBe(true);
    expect(validarNomeEtiqueta('a'.repeat(31)).ok).toBe(false);
    expect(validarNomeEtiqueta('<script>').ok).toBe(false);
    expect(validarNomeEtiqueta('😀').ok).toBe(false);
    expect(validarNomeEtiqueta('   ').ok).toBe(false);
  });
  it('valida os kits do carrinho', () => {
    expect(validarItens([{ variacao: 'vinil-branco', fonte: 'cursiva', nomes: ['Ana', 'Bia', 'Caio'], quantidade: 1 }]).ok).toBe(true);
    expect(validarItens([{ variacao: 'vinil-branco', fonte: 'cursiva', nomes: ['A', 'B', 'C', 'D'] }]).ok).toBe(false);
    expect(validarItens([{ variacao: 'vinil-branco', fonte: 'comic', nomes: ['Ana'] }]).ok).toBe(false);
    expect(validarItens([{ variacao: 'vinil-branco', fonte: 'cursiva', nomes: ['Ana'], quantidade: 21 }]).ok).toBe(false);
    expect(validarItens(Array.from({ length: 11 }, () => ({ variacao: 'vinil-branco', fonte: 'cursiva', nomes: ['Ana'], quantidade: 2 }))).ok).toBe(false);
  });
  it('valida cliente, endereço e o pedido completo', () => {
    const cliente = { nome: 'Maria Souza', email: 'Maria@Exemplo.com', cpf: '52998224725', telefone: '14998123456' };
    const endereco = { cep: '17400-000', logradouro: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Garça', uf: 'sp' };
    expect(validarCliente(cliente).cliente.email).toBe('maria@exemplo.com');
    expect(validarCliente({ ...cliente, nome: 'Maria' }).ok).toBe(false);
    expect(validarEndereco(endereco).endereco).toMatchObject({ cep: '17400000', uf: 'SP', complemento: '' });
    expect(validarEndereco({ ...endereco, uf: 'XX' }).ok).toBe(false);
    const pedido = validarPedido({ itens: [{ variacao: 'vinil-branco', fonte: 'cursiva', nomes: ['Ana'] }], cliente, endereco, frete: { codigo: '03298' } });
    expect(pedido.ok).toBe(true);
    expect(validarPedido({ itens: [], cliente, endereco, frete: {} }).ok).toBe(false);
  });
});

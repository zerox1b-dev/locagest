import { describe, expect, it } from 'vitest';
import { centavosParaCampo, formatarReais, reaisParaCentavos } from './dinheiro';

describe('reaisParaCentavos', () => {
  it.each([
    ['10', 1000],
    ['10,5', 1050],
    ['10,50', 1050],
    ['0,99', 99],
    ['1.234,56', 123456],
    ['1234,56', 123456],
    ['R$ 1.234,56', 123456],
    ['1234.56', 123456],
    ['1.234', 123400],
    ['0', 0],
  ])('lê %s', (texto, esperado) => {
    expect(reaisParaCentavos(texto)).toBe(esperado);
  });

  it.each(['', 'abc', '-5', '1,234', '10,500', '1.2.3', '12,', ',50'])('rejeita %s', (texto) => {
    expect(reaisParaCentavos(texto)).toBeNull();
  });
});

describe('formatação', () => {
  it('formata em reais', () => {
    expect(formatarReais(123456)).toBe('R$ 1.234,56');
    expect(formatarReais(5)).toBe('R$ 0,05');
  });

  it('prepara o campo de edição e volta ao mesmo valor', () => {
    expect(centavosParaCampo(123456)).toBe('1.234,56');
    expect(reaisParaCentavos(centavosParaCampo(123456))).toBe(123456);
  });
});

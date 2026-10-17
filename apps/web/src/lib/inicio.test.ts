import { describe, expect, it } from 'vitest';
import { mesCurto, mesPorExtenso, variacaoPercentual } from './inicio';

describe('variação sobre o mês anterior', () => {
  it('calcula em porcentagem arredondada', () => {
    expect(variacaoPercentual(112, 100)).toBe(12);
    expect(variacaoPercentual(90, 100)).toBe(-10);
    expect(variacaoPercentual(100, 100)).toBe(0);
  });
  it('sem base de comparação não inventa variação', () => {
    expect(variacaoPercentual(500, 0)).toBeNull();
  });
});

describe('nomes de mês', () => {
  it('abrevia e escreve por extenso', () => {
    expect(mesCurto('2026-10')).toBe('out');
    expect(mesCurto('2026-03')).toBe('mar');
    expect(mesPorExtenso('2026-10')).toBe('outubro de 2026');
  });
});

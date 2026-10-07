import { describe, expect, it } from 'vitest';
import { dataPorExtenso, valorPorExtenso } from './extenso';

describe('valorPorExtenso', () => {
  it.each([
    [0, 'zero reais'],
    [100, 'um real'],
    [1, 'um centavo'],
    [50, 'cinquenta centavos'],
    [101, 'um real e um centavo'],
    [2_000, 'vinte reais'],
    [1_900, 'dezenove reais'],
    [10_000, 'cem reais'],
    [10_100, 'cento e um reais'],
    [25_000, 'duzentos e cinquenta reais'],
    [100_000, 'mil reais'],
    [150_050, 'mil e quinhentos reais e cinquenta centavos'],
    [123_456, 'mil duzentos e trinta e quatro reais e cinquenta e seis centavos'],
    [210_000, 'dois mil e cem reais'],
    [1_100_000, 'onze mil reais'],
    [20_000_000, 'duzentos mil reais'],
    [100_000_000, 'um milhão de reais'],
    [250_000_000, 'dois milhões e quinhentos mil reais'],
    [100_100_000, 'um milhão e mil reais'],
    [200_000_000, 'dois milhões de reais'],
    [100_000_000_00, 'cem milhões de reais'],
  ])('%i centavos -> %s', (centavos, esperado) => {
    expect(valorPorExtenso(centavos)).toBe(esperado);
  });

  it('recusa valor inválido', () => {
    expect(valorPorExtenso(-1)).toBe('');
    expect(valorPorExtenso(1.5)).toBe('');
  });
});

describe('dataPorExtenso', () => {
  it('escreve a data por extenso', () => {
    expect(dataPorExtenso('2026-10-06')).toBe('6 de outubro de 2026');
    expect(dataPorExtenso('2026-03-01')).toBe('1º de março de 2026');
  });

  it('devolve vazio para data inválida', () => {
    expect(dataPorExtenso('06/10/2026')).toBe('');
    expect(dataPorExtenso('2026-13-01')).toBe('');
  });
});

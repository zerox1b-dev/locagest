import { describe, expect, it } from 'vitest';
import { faixaDeVencimento, interpretarMarcos, MARCOS_PADRAO, textoDoPrazo } from './avisos';

describe('interpretarMarcos', () => {
  it('lê números separados por vírgula, ponto e vírgula ou espaço, sem repetir e do maior para o menor', () => {
    expect(interpretarMarcos('30, 15, 7, 0')).toEqual([30, 15, 7, 0]);
    expect(interpretarMarcos('1;7 30 7')).toEqual([30, 7, 1]);
    expect(interpretarMarcos(' 0 ')).toEqual([0]);
  });

  it('recusa lista vazia, texto, negativos, decimais e acima de um ano', () => {
    for (const ruim of ['', '   ', 'a, 3', '-1', '1.5', '366', '1000', '7 dias']) expect(interpretarMarcos(ruim), ruim).toBeNull();
  });

  it('o padrão de instalação é válido e ordenado', () => {
    expect(interpretarMarcos(MARCOS_PADRAO.join(','))).toEqual([...MARCOS_PADRAO]);
  });
});

describe('faixas e textos do prazo', () => {
  it.each([
    [-3, 'vencido', 'Vencido há 3 dias'],
    [-1, 'vencido', 'Vencido há 1 dia'],
    [0, 'hoje', 'Vence hoje'],
    [1, 'urgente', 'Vence em 1 dia'],
    [7, 'urgente', 'Vence em 7 dias'],
    [8, 'proximo', 'Vence em 8 dias'],
    [15, 'proximo', 'Vence em 15 dias'],
    [16, 'normal', 'Vence em 16 dias'],
    [90, 'normal', 'Vence em 90 dias'],
  ])('%i dias -> %s', (dias, faixa, texto) => {
    expect(faixaDeVencimento(dias)).toBe(faixa);
    expect(textoDoPrazo(dias)).toBe(texto);
  });
});

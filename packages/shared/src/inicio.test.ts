import { describe, expect, it } from 'vitest';
import { interpretarLayoutInicio, LAYOUT_INICIO_PADRAO, TAMANHO_MINIMO_INICIO } from './inicio';

describe('arranjo da tela inicial', () => {
  it('o padrão de instalação é válido e respeita os tamanhos mínimos', () => {
    expect(interpretarLayoutInicio(LAYOUT_INICIO_PADRAO)).toEqual(LAYOUT_INICIO_PADRAO);
    for (const i of LAYOUT_INICIO_PADRAO) {
      expect(i.w).toBeGreaterThanOrEqual(TAMANHO_MINIMO_INICIO[i.k].w);
      expect(i.h).toBeGreaterThanOrEqual(TAMANHO_MINIMO_INICIO[i.k].h);
    }
  });
  it('aceita só alguns blocos (o resto fica oculto)', () => {
    expect(interpretarLayoutInicio([{ k: 'estoque', x: 3, y: 2, w: 4, h: 4 }])).toHaveLength(1);
    expect(interpretarLayoutInicio([])).toEqual([]);
  });
  it('recusa o que não é um arranjo válido', () => {
    expect(interpretarLayoutInicio('texto')).toBeNull();
    expect(interpretarLayoutInicio([{ k: 'estoque', x: 10, y: 0, w: 4, h: 4 }])).toBeNull();
    expect(interpretarLayoutInicio([{ k: 'grafico', x: 0, y: 0, w: 1, h: 1 }])).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { composicaoAutomatica, composicaoEhAutomatica, composicaoInicial, textoDoPeriodo } from './orcamento';

const precos = { mensal: null, quinzenal: null, semanal: null, diaria: 15_000, meia_diaria: 9_000, hora: null };

describe('composição automática com meia diária', () => {
  it('um dia só vale 1 diária; com meia diária, 1 meia diária no lugar', () => {
    expect(composicaoAutomatica('2026-04-01', '2026-04-01')).toMatchObject({ diaria: 1, meia_diaria: 0 });
    expect(composicaoAutomatica('2026-04-01', '2026-04-01', true)).toMatchObject({ diaria: 0, meia_diaria: 1 });
  });

  it('a meia diária é ignorada quando o período tem mais de um dia', () => {
    expect(composicaoAutomatica('2026-04-01', '2026-04-04', true)).toMatchObject({ diaria: 3, meia_diaria: 0 });
  });

  it('o item nasce com 1 meia diária e o preço dela, e volta a ser automático', () => {
    const c = composicaoInicial(precos, '2026-04-01', '2026-04-01', true);
    expect(c.meia_diaria).toEqual({ quantidade: 1, valor: 9_000 });
    expect(c.diaria).toEqual({ quantidade: 0, valor: 15_000 });
    expect(composicaoEhAutomatica(c, '2026-04-01', '2026-04-01', true)).toBe(true);
    expect(composicaoEhAutomatica(c, '2026-04-01', '2026-04-01', false)).toBe(false);
  });
});

describe('texto do período no Resumo', () => {
  it('divide o período em meses, quinzenas, semanas e dias', () => {
    expect(textoDoPeriodo('2026-04-01', '2026-05-16', null)).toBe('45 dias = 1 mês + 1 quinzena');
    expect(textoDoPeriodo('2026-04-01', '2026-04-01', null)).toBe('1 dia = 1 dia');
  });

  it('com meia diária mostra o período escolhido', () => {
    expect(textoDoPeriodo('2026-04-01', '2026-04-01', { de: '08:00', ate: '14:00' })).toBe('1 meia diária, das 08:00 às 14:00');
  });

  it('fica vazio sem datas válidas', () => {
    expect(textoDoPeriodo('', '', null)).toBeNull();
    expect(textoDoPeriodo('2026-04-10', '2026-04-01', null)).toBeNull();
  });
});

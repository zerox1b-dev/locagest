import { describe, expect, it } from 'vitest';
import {
  comporPeriodo,
  dataValida,
  diferencaEmDias,
  formatarDataIso,
  periodosSeSobrepoem,
  somarDias,
  somarMeses,
} from './periodo';

describe('datas', () => {
  it('valida datas reais', () => {
    expect(dataValida('2026-02-28')).toBe(true);
    expect(dataValida('2028-02-29')).toBe(true);
    expect(dataValida('2026-02-29')).toBe(false);
    expect(dataValida('2026-13-01')).toBe(false);
    expect(dataValida('26-01-01')).toBe(false);
    expect(dataValida('')).toBe(false);
  });

  it('conta dias entre datas', () => {
    expect(diferencaEmDias('2026-04-01', '2026-04-16')).toBe(15);
    expect(diferencaEmDias('2026-12-31', '2027-01-01')).toBe(1);
    expect(diferencaEmDias('2028-02-28', '2028-03-01')).toBe(2);
    expect(somarDias('2026-04-01', 45)).toBe('2026-05-16');
  });

  it('soma meses sem estourar o fim do mês', () => {
    expect(somarMeses('2026-01-05', 1)).toBe('2026-02-05');
    expect(somarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(somarMeses('2028-01-31', 1)).toBe('2028-02-29');
    expect(somarMeses('2026-01-31', 2)).toBe('2026-03-31');
    expect(somarMeses('2026-11-15', 3)).toBe('2027-02-15');
  });

  it('formata', () => {
    expect(formatarDataIso('2026-10-06')).toBe('06/10/2026');
  });
});

describe('comporPeriodo', () => {
  it('o dia da devolução não conta: 1/4 a 16/4 são 15 diárias (2 semanas e 1 dia)', () => {
    expect(comporPeriodo('2026-04-01', '2026-04-16')).toEqual({ totalDias: 15, meses: 0, semanas: 2, dias: 1 });
  });

  it('45 dias a partir de 1/4 = 1 mês + 2 semanas + 1 dia', () => {
    expect(comporPeriodo('2026-04-01', '2026-05-16')).toEqual({ totalDias: 45, meses: 1, semanas: 2, dias: 1 });
  });

  it('mês de calendário: de 5/1 a 5/2 é 1 mês (31 dias) e de 5/2 a 5/3 é 1 mês (28 dias)', () => {
    expect(comporPeriodo('2026-01-05', '2026-02-05')).toEqual({ totalDias: 31, meses: 1, semanas: 0, dias: 0 });
    expect(comporPeriodo('2026-02-05', '2026-03-05')).toEqual({ totalDias: 28, meses: 1, semanas: 0, dias: 0 });
  });

  it('ano bissexto', () => {
    expect(comporPeriodo('2028-02-05', '2028-03-05')).toEqual({ totalDias: 29, meses: 1, semanas: 0, dias: 0 });
  });

  it('início no dia 31 não deriva entre os meses', () => {
    // 31/1 + 1 mês = 28/2; + 2 meses = 31/3 (e não 28/3).
    expect(comporPeriodo('2026-01-31', '2026-02-28')).toEqual({ totalDias: 28, meses: 1, semanas: 0, dias: 0 });
    expect(comporPeriodo('2026-01-31', '2026-03-31')).toEqual({ totalDias: 59, meses: 2, semanas: 0, dias: 0 });
    expect(comporPeriodo('2026-01-30', '2026-03-01')).toEqual({ totalDias: 30, meses: 1, semanas: 0, dias: 1 });
  });

  it('passa de um ano', () => {
    expect(comporPeriodo('2026-12-15', '2027-12-15')).toEqual({ totalDias: 365, meses: 12, semanas: 0, dias: 0 });
  });

  it('um dia só e só diárias', () => {
    expect(comporPeriodo('2026-04-01', '2026-04-02')).toEqual({ totalDias: 1, meses: 0, semanas: 0, dias: 1 });
    expect(comporPeriodo('2026-04-01', '2026-04-07')).toEqual({ totalDias: 6, meses: 0, semanas: 0, dias: 6 });
    expect(comporPeriodo('2026-04-01', '2026-04-08')).toEqual({ totalDias: 7, meses: 0, semanas: 1, dias: 0 });
  });

  it('a soma sempre fecha com o total de dias', () => {
    for (const [ini, fim] of [
      ['2026-01-29', '2026-05-03'],
      ['2026-03-31', '2026-09-30'],
      ['2028-02-29', '2029-02-28'],
    ] as const) {
      const c = comporPeriodo(ini, fim)!;
      const dias = diferencaEmDias(ini, somarMeses(ini, c.meses)) + c.semanas * 7 + c.dias;
      expect(dias).toBe(c.totalDias);
    }
  });

  it('recusa período inválido ou invertido', () => {
    expect(comporPeriodo('2026-04-01', '2026-04-01')).toBeNull();
    expect(comporPeriodo('2026-04-10', '2026-04-01')).toBeNull();
    expect(comporPeriodo('2026-02-30', '2026-04-01')).toBeNull();
  });
});

describe('periodosSeSobrepoem', () => {
  it('as pontas contam: o dia da devolução continua bloqueado', () => {
    expect(periodosSeSobrepoem('2026-04-01', '2026-04-10', '2026-04-10', '2026-04-20')).toBe(true);
    expect(periodosSeSobrepoem('2026-04-01', '2026-04-10', '2026-04-11', '2026-04-20')).toBe(false);
    expect(periodosSeSobrepoem('2026-04-05', '2026-04-06', '2026-04-01', '2026-04-30')).toBe(true);
  });
});

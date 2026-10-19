import { describe, expect, it } from 'vitest';
import {
  comporPeriodo,
  DIAS_NA_QUINZENA,
  DIAS_NA_SEMANA,
  DIAS_NO_MES,
  dataValida,
  diasCobrados,
  erroDaMeiaDiaria,
  textoDaMeiaDiaria,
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

describe('diasCobrados', () => {
  it('a devolução não conta, mas o mesmo dia vale 1 diária', () => {
    expect(diasCobrados('2026-04-01', '2026-04-16')).toBe(15);
    expect(diasCobrados('2026-04-01', '2026-04-02')).toBe(1);
    expect(diasCobrados('2026-04-01', '2026-04-01')).toBe(1);
  });

  it('é 0 quando a data final vem antes ou há data inválida', () => {
    expect(diasCobrados('2026-04-10', '2026-04-01')).toBe(0);
    expect(diasCobrados('2026-02-30', '2026-04-01')).toBe(0);
  });
});

describe('comporPeriodo', () => {
  it('o dia da devolução não conta: 1/4 a 16/4 são 15 diárias (1 quinzena)', () => {
    expect(comporPeriodo('2026-04-01', '2026-04-16')).toEqual({ totalDias: 15, meses: 0, quinzenas: 1, semanas: 0, dias: 0 });
  });

  it('45 dias = 1 mês + 1 quinzena', () => {
    expect(comporPeriodo('2026-04-01', '2026-05-16')).toEqual({ totalDias: 45, meses: 1, quinzenas: 1, semanas: 0, dias: 0 });
  });

  it('o mês vale sempre 30 dias, qualquer que seja o mês do calendário', () => {
    expect(comporPeriodo('2026-01-05', '2026-02-04')).toEqual({ totalDias: 30, meses: 1, quinzenas: 0, semanas: 0, dias: 0 });
    // Janeiro tem 31 dias: de 5/1 a 5/2 sobra 1 diária depois do mês.
    expect(comporPeriodo('2026-01-05', '2026-02-05')).toEqual({ totalDias: 31, meses: 1, quinzenas: 0, semanas: 0, dias: 1 });
    // Fevereiro tem 28: de 5/2 a 5/3 não fecha um mês.
    expect(comporPeriodo('2026-02-05', '2026-03-05')).toEqual({ totalDias: 28, meses: 0, quinzenas: 1, semanas: 1, dias: 6 });
  });

  it('passa de um ano', () => {
    expect(comporPeriodo('2026-12-15', '2027-12-15')).toEqual({ totalDias: 365, meses: 12, quinzenas: 0, semanas: 0, dias: 5 });
  });

  it('só diárias, semanas e quinzenas nos intervalos curtos', () => {
    expect(comporPeriodo('2026-04-01', '2026-04-02')).toEqual({ totalDias: 1, meses: 0, quinzenas: 0, semanas: 0, dias: 1 });
    expect(comporPeriodo('2026-04-01', '2026-04-07')).toEqual({ totalDias: 6, meses: 0, quinzenas: 0, semanas: 0, dias: 6 });
    expect(comporPeriodo('2026-04-01', '2026-04-08')).toEqual({ totalDias: 7, meses: 0, quinzenas: 0, semanas: 1, dias: 0 });
    expect(comporPeriodo('2026-04-01', '2026-04-24')).toEqual({ totalDias: 23, meses: 0, quinzenas: 1, semanas: 1, dias: 1 });
  });

  it('retirar e devolver no mesmo dia é 1 diária', () => {
    expect(comporPeriodo('2026-04-01', '2026-04-01')).toEqual({ totalDias: 1, meses: 0, quinzenas: 0, semanas: 0, dias: 1 });
  });

  it('a soma sempre fecha com o total de dias', () => {
    for (const [ini, fim] of [
      ['2026-01-29', '2026-05-03'],
      ['2026-03-31', '2026-09-30'],
      ['2028-02-29', '2029-02-28'],
      ['2026-04-01', '2026-04-01'],
    ] as const) {
      const c = comporPeriodo(ini, fim)!;
      expect(c.meses * DIAS_NO_MES + c.quinzenas * DIAS_NA_QUINZENA + c.semanas * DIAS_NA_SEMANA + c.dias).toBe(c.totalDias);
    }
  });

  it('recusa período inválido ou invertido', () => {
    expect(comporPeriodo('2026-04-10', '2026-04-01')).toBeNull();
    expect(comporPeriodo('2026-02-30', '2026-04-01')).toBeNull();
  });
});

describe('meia diária', () => {
  it('só vale em locação de um dia, com horas cheias e fim depois do início', () => {
    expect(erroDaMeiaDiaria('2026-04-01', '2026-04-01', null, null)).toBeNull();
    expect(erroDaMeiaDiaria('2026-04-01', '2026-04-01', '08:00', '14:00')).toBeNull();
    expect(erroDaMeiaDiaria('2026-04-01', '2026-04-01', '18:00', '24:00')).toBeNull();
    expect(erroDaMeiaDiaria('2026-04-01', '2026-04-02', '08:00', '14:00')).toContain('um dia');
    expect(erroDaMeiaDiaria('2026-04-01', '2026-04-01', '08:00', null)).toContain('início e o fim');
    expect(erroDaMeiaDiaria('2026-04-01', '2026-04-01', '08:30', '14:00')).toContain('horas cheias');
    expect(erroDaMeiaDiaria('2026-04-01', '2026-04-01', '14:00', '08:00')).toContain('depois do início');
    expect(erroDaMeiaDiaria('2026-04-01', '2026-04-01', '08:00', '08:00')).toContain('depois do início');
    expect(textoDaMeiaDiaria('08:00', '14:00')).toBe('das 08:00 às 14:00');
  });
});

describe('periodosSeSobrepoem', () => {
  it('as pontas contam: o dia da devolução continua bloqueado', () => {
    expect(periodosSeSobrepoem('2026-04-01', '2026-04-10', '2026-04-10', '2026-04-20')).toBe(true);
    expect(periodosSeSobrepoem('2026-04-01', '2026-04-10', '2026-04-11', '2026-04-20')).toBe(false);
    expect(periodosSeSobrepoem('2026-04-05', '2026-04-06', '2026-04-01', '2026-04-30')).toBe(true);
  });
});

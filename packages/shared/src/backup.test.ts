import { describe, expect, it } from 'vitest';
import {
  AGENDAMENTO_BACKUP_PADRAO,
  backupDevido,
  ocorrenciaAnterior,
  proximaOcorrencia,
  salvarAgendamentoBackupSchema,
  textoDoAgendamento,
  type AgendamentoBackup,
} from './backup';

const ag = (extra: Partial<AgendamentoBackup> = {}): AgendamentoBackup => ({ ...AGENDAMENTO_BACKUP_PADRAO, pasta: 'C:\Backups', ...extra });
/** Datas locais (o backup usa a hora do computador). */
const d = (ano: number, mes: number, dia: number, h = 0, m = 0) => new Date(ano, mes - 1, dia, h, m, 0, 0);

describe('quando o backup roda', () => {
  it('diário: hoje se a hora ainda não passou, senão amanhã', () => {
    expect(proximaOcorrencia(ag({ hora: '22:00' }), d(2026, 10, 20, 15, 0))).toEqual(d(2026, 10, 20, 22, 0));
    expect(proximaOcorrencia(ag({ hora: '22:00' }), d(2026, 10, 20, 22, 0))).toEqual(d(2026, 10, 21, 22, 0));
    expect(ocorrenciaAnterior(ag({ hora: '22:00' }), d(2026, 10, 20, 15, 0))).toEqual(d(2026, 10, 19, 22, 0));
    expect(ocorrenciaAnterior(ag({ hora: '22:00' }), d(2026, 10, 20, 22, 0))).toEqual(d(2026, 10, 20, 22, 0));
  });

  it('semanal: só nos dias escolhidos (20/10/2026 é uma terça)', () => {
    const a = ag({ frequencia: 'semanal', diasSemana: [1, 3, 5], hora: '08:30' });
    expect(proximaOcorrencia(a, d(2026, 10, 20, 9, 0))).toEqual(d(2026, 10, 21, 8, 30)); // quarta
    expect(proximaOcorrencia(a, d(2026, 10, 23, 9, 0))).toEqual(d(2026, 10, 26, 8, 30)); // sexta passou: segunda
    expect(ocorrenciaAnterior(a, d(2026, 10, 20, 9, 0))).toEqual(d(2026, 10, 19, 8, 30)); // segunda
  });

  it('mensal: no dia escolhido; dia 31 vale o último dia em mês mais curto', () => {
    const a = ag({ frequencia: 'mensal', diaMes: 31, hora: '23:00' });
    expect(proximaOcorrencia(a, d(2026, 10, 20, 9, 0))).toEqual(d(2026, 10, 31, 23, 0));
    expect(proximaOcorrencia(a, d(2026, 11, 1, 9, 0))).toEqual(d(2026, 11, 30, 23, 0));
    expect(proximaOcorrencia(a, d(2026, 2, 10, 9, 0))).toEqual(d(2026, 2, 28, 23, 0));
    expect(ocorrenciaAnterior(ag({ frequencia: 'mensal', diaMes: 5, hora: '07:00' }), d(2026, 10, 20, 9, 0))).toEqual(d(2026, 10, 5, 7, 0));
  });

  it('semanal sem nenhum dia não tem próxima execução', () => {
    expect(proximaOcorrencia(ag({ frequencia: 'semanal', diasSemana: [] }), d(2026, 10, 20, 9, 0))).toBeNull();
  });
});

describe('backup devido', () => {
  const agora = d(2026, 10, 20, 22, 5);

  it('desligado (sem pasta) nunca está devendo', () => {
    expect(backupDevido(ag({ pasta: null }), null, d(2026, 10, 1), agora)).toBe(false);
  });

  it('roda quando passou do horário e ainda não fez o de hoje', () => {
    expect(backupDevido(ag(), d(2026, 10, 19, 22, 1), d(2026, 10, 1), agora)).toBe(true);
    expect(backupDevido(ag(), d(2026, 10, 20, 22, 1), d(2026, 10, 1), agora)).toBe(false);
  });

  it('ligar o backup depois do horário de hoje não dispara o de ontem, só o próximo', () => {
    const salvoAs15 = d(2026, 10, 20, 15, 0);
    expect(backupDevido(ag(), null, salvoAs15, d(2026, 10, 20, 15, 5))).toBe(false);
    expect(backupDevido(ag(), null, salvoAs15, agora)).toBe(true);
  });

  it('computador desligado na hora agendada recupera na próxima abertura', () => {
    // O backup das 22h de ontem não rodou; hoje às 9h o sistema abre.
    expect(backupDevido(ag(), d(2026, 10, 18, 22, 1), d(2026, 10, 1), d(2026, 10, 20, 9, 0))).toBe(true);
  });
});

describe('texto da agenda', () => {
  it('descreve cada frequência', () => {
    expect(textoDoAgendamento(ag())).toBe('Todos os dias às 22:00');
    expect(textoDoAgendamento(ag({ frequencia: 'semanal', diasSemana: [1, 3, 5], hora: '08:30' }))).toBe('Seg, qua e sex às 08:30');
    expect(textoDoAgendamento(ag({ frequencia: 'semanal', diasSemana: [0], hora: '08:30' }))).toBe('Dom às 08:30');
    expect(textoDoAgendamento(ag({ frequencia: 'mensal', diaMes: 5 }))).toBe('Todo dia 5 às 22:00');
  });
});

describe('salvarAgendamentoBackupSchema', () => {
  const base = { pasta: 'C:\Backups', frequencia: 'diaria', hora: '22:00', diasSemana: [1, 2], diaMes: 1, manter: 10 };

  it('aceita e normaliza (dias sem repetir e em ordem; pasta vazia vira desligado)', () => {
    expect(salvarAgendamentoBackupSchema.parse({ ...base, diasSemana: [5, 1, 5] }).diasSemana).toEqual([1, 5]);
    expect(salvarAgendamentoBackupSchema.parse({ ...base, pasta: '  ' }).pasta).toBeNull();
    expect(salvarAgendamentoBackupSchema.parse({ ...base, pasta: undefined }).pasta).toBeNull();
  });

  it('recusa hora, dia e quantidade fora das regras', () => {
    for (const ruim of [{ hora: '24:00' }, { hora: '9:00' }, { diaMes: 0 }, { diaMes: 32 }, { manter: 0 }, { manter: 101 }, { frequencia: 'anual' }]) {
      expect(salvarAgendamentoBackupSchema.safeParse({ ...base, ...ruim }).success).toBe(false);
    }
  });

  it('semanal exige ao menos um dia, mas só quando há pasta', () => {
    expect(salvarAgendamentoBackupSchema.safeParse({ ...base, frequencia: 'semanal', diasSemana: [] }).success).toBe(false);
    expect(salvarAgendamentoBackupSchema.safeParse({ ...base, pasta: null, frequencia: 'semanal', diasSemana: [] }).success).toBe(true);
  });
});

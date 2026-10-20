import { z } from 'zod';

/**
 * Backup automático: o administrador escolhe uma pasta, o horário e quando repetir (todo dia, em dias da semana ou num dia do mês).
 * As datas e horas são as do computador onde o sistema roda. A pasta vazia (null) significa backup automático desligado.
 */
export const FREQUENCIAS_BACKUP = ['diaria', 'semanal', 'mensal'] as const;
export type FrequenciaBackup = (typeof FREQUENCIAS_BACKUP)[number];

export const ROTULO_FREQUENCIA_BACKUP: Record<FrequenciaBackup, string> = {
  diaria: 'Todos os dias',
  semanal: 'Toda semana',
  mensal: 'Todo mês',
};

/** Abreviações dos dias da semana, de domingo (0) a sábado (6). */
export const DIAS_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;

export interface AgendamentoBackup {
  /** Pasta onde os arquivos de backup são gravados; null = desligado. */
  pasta: string | null;
  frequencia: FrequenciaBackup;
  /** Hora do backup, "HH:MM" (24 horas). */
  hora: string;
  /** Dias da semana (0 = domingo a 6 = sábado); vale na frequência semanal. */
  diasSemana: number[];
  /** Dia do mês (1 a 31); vale na frequência mensal. Em mês mais curto, vale o último dia. */
  diaMes: number;
  /** Quantas cópias automáticas guardar na pasta; as mais antigas são apagadas. */
  manter: number;
}

export const AGENDAMENTO_BACKUP_PADRAO: AgendamentoBackup = {
  pasta: null,
  frequencia: 'diaria',
  hora: '22:00',
  diasSemana: [1, 2, 3, 4, 5],
  diaMes: 1,
  manter: 10,
};

export interface EstadoAgendamentoBackup extends AgendamentoBackup {
  /** Há pasta definida, ou seja, o backup automático está ligado. */
  ativo: boolean;
  /** Quando o último backup automático terminou (ISO); null se nunca rodou. */
  ultimoEm: string | null;
  ultimoResultado: 'ok' | 'erro' | null;
  ultimoErro: string | null;
  /** Nome do último arquivo gravado com sucesso. */
  ultimoArquivo: string | null;
  /** Próximo horário previsto (ISO); null se desligado. */
  proximoEm: string | null;
}

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const salvarAgendamentoBackupSchema = z
  .object({
    pasta: z
      .string()
      .trim()
      .max(500, 'O caminho da pasta é longo demais.')
      .nullish()
      .transform((v) => (v ? v : null)),
    frequencia: z.enum(FREQUENCIAS_BACKUP, 'Escolha a frequência do backup.'),
    hora: z.string().regex(HORA, 'Informe a hora no formato 22:00.'),
    diasSemana: z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .transform((d) => [...new Set(d)].sort((a, b) => a - b)),
    diaMes: z.number('Informe o dia do mês.').int('Informe o dia do mês.').min(1, 'O dia vai de 1 a 31.').max(31, 'O dia vai de 1 a 31.'),
    manter: z.number('Informe quantas cópias guardar.').int('Informe quantas cópias guardar.').min(1, 'Guarde ao menos 1 cópia.').max(100, 'No máximo 100 cópias.'),
  })
  .superRefine((a, ctx) => {
    if (a.pasta && a.frequencia === 'semanal' && a.diasSemana.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['diasSemana'], message: 'Escolha ao menos um dia da semana.' });
    }
  });
export type SalvarAgendamentoBackupInput = z.output<typeof salvarAgendamentoBackupSchema>;

// ---------- Quando o backup roda ----------

function minutosDaHora(hora: string): { h: number; m: number } {
  const [h = '0', m = '0'] = hora.split(':');
  return { h: Number(h), m: Number(m) };
}

/** O dia `base` (hora local zerada) deslocado em `dias`, sem erro na troca de horário de verão. */
function diaDepois(base: Date, dias: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + dias);
}

/** Este dia faz parte da agenda? Em mês mais curto, o dia 31 vale o último dia do mês. */
function diaValeNaAgenda(a: AgendamentoBackup, dia: Date): boolean {
  if (a.frequencia === 'diaria') return true;
  if (a.frequencia === 'semanal') return a.diasSemana.includes(dia.getDay());
  const ultimoDoMes = new Date(dia.getFullYear(), dia.getMonth() + 1, 0).getDate();
  return dia.getDate() === Math.min(a.diaMes, ultimoDoMes);
}

function nesteDia(dia: Date, hora: string): Date {
  const { h, m } = minutosDaHora(hora);
  return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), h, m, 0, 0);
}

/** Último horário agendado que já passou (até `agora`, inclusive); null se não há nenhum nos últimos dois meses. */
export function ocorrenciaAnterior(a: AgendamentoBackup, agora: Date): Date | null {
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  for (let i = 0; i <= 62; i++) {
    const dia = diaDepois(hoje, -i);
    if (!diaValeNaAgenda(a, dia)) continue;
    const quando = nesteDia(dia, a.hora);
    if (quando.getTime() <= agora.getTime()) return quando;
  }
  return null;
}

/** Próximo horário agendado depois de `agora` (exclusive); null se a agenda não tem nenhum dia (semanal sem dias). */
export function proximaOcorrencia(a: AgendamentoBackup, agora: Date): Date | null {
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  for (let i = 0; i <= 62; i++) {
    const dia = diaDepois(hoje, i);
    if (!diaValeNaAgenda(a, dia)) continue;
    const quando = nesteDia(dia, a.hora);
    if (quando.getTime() > agora.getTime()) return quando;
  }
  return null;
}

/**
 * O backup está devendo? Sim quando o último horário agendado que já passou é depois do último backup feito e depois de a agenda ter sido
 * salva (assim, ligar o backup às 15h não dispara o de ontem, mas computador desligado na hora agendada recupera na próxima abertura).
 */
export function backupDevido(a: AgendamentoBackup, ultimoEm: Date | null, configuradoEm: Date, agora: Date): boolean {
  if (!a.pasta) return false;
  const quando = ocorrenciaAnterior(a, agora);
  if (!quando) return false;
  const marco = Math.max(ultimoEm?.getTime() ?? 0, configuradoEm.getTime());
  return quando.getTime() > marco;
}

/** Texto curto da agenda, para mostrar na tela: "Todos os dias às 22:00", "Seg, qua e sex às 22:00", "Todo dia 5 às 22:00". */
export function textoDoAgendamento(a: AgendamentoBackup): string {
  if (a.frequencia === 'diaria') return `Todos os dias às ${a.hora}`;
  if (a.frequencia === 'semanal') {
    const nomes = a.diasSemana.map((d) => DIAS_DA_SEMANA[d]?.slice(0, 3)).filter(Boolean) as string[];
    if (nomes.length === 0) return 'Nenhum dia escolhido';
    const lista = nomes.length === 1 ? nomes[0]! : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
    return `${lista.charAt(0).toUpperCase()}${lista.slice(1)} às ${a.hora}`;
  }
  return `Todo dia ${a.diaMes} às ${a.hora}`;
}

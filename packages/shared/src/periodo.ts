/**
 * Período de locação pelo calendário. Datas são texto ISO "AAAA-MM-DD" (sem horário, sem fuso).
 *
 * A data final é o dia da **devolução** e **não conta** como diária: 1/4 a 16/4 são 15 diárias.
 * (Para a disponibilidade o dia da devolução continua bloqueado; isso é da regra de estoque.)
 */

const REGEX_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_POR_DIA = 86_400_000;

/** Converte "AAAA-MM-DD" em dias desde 1970 (UTC), ou null se não for uma data real. */
function diasDesdeEpoca(iso: string): number | null {
  const m = REGEX_DATA.exec(iso);
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(ano, mes - 1, dia);
  const d = new Date(t);
  // Recusa 31/02 e semelhantes (o JS "corrigiria" para março).
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return t / MS_POR_DIA;
}

export const dataValida = (iso: string) => diasDesdeEpoca(iso) !== null;

function paraIso(dias: number): string {
  return new Date(dias * MS_POR_DIA).toISOString().slice(0, 10);
}

/** Diferença em dias entre duas datas (b - a). */
export function diferencaEmDias(a: string, b: string): number {
  const da = diasDesdeEpoca(a);
  const db = diasDesdeEpoca(b);
  if (da === null || db === null) throw new Error(`Data inválida: ${da === null ? a : b}`);
  return db - da;
}

export function somarDias(iso: string, dias: number): string {
  const d = diasDesdeEpoca(iso);
  if (d === null) throw new Error(`Data inválida: ${iso}`);
  return paraIso(d + dias);
}

/**
 * Soma meses de calendário. Se o dia não existir no mês de destino (31/1 + 1 mês),
 * usa o último dia do mês (28 ou 29/2).
 */
export function somarMeses(iso: string, meses: number): string {
  const m = REGEX_DATA.exec(iso);
  if (!m || !dataValida(iso)) throw new Error(`Data inválida: ${iso}`);
  const ano = Number(m[1]);
  const mes = Number(m[2]) - 1 + meses;
  const dia = Number(m[3]);
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes, Math.min(dia, ultimoDia))).toISOString().slice(0, 10);
}

/** Dias que o mês vale na cobrança: fixo, sem olhar o calendário. */
export const DIAS_NO_MES = 30;
/** Dias que a quinzena vale na cobrança. */
export const DIAS_NA_QUINZENA = 15;
/** Dias que a semana vale na cobrança. */
export const DIAS_NA_SEMANA = 7;

export interface ComposicaoPeriodo {
  totalDias: number;
  meses: number;
  quinzenas: number;
  semanas: number;
  dias: number;
}

/**
 * Dias cobrados entre as datas: a devolução não conta, mas retirar e devolver no mesmo dia vale 1 diária.
 * Devolve 0 se a data final for anterior à inicial ou alguma data for inválida.
 */
export function diasCobrados(inicio: string, fim: string): number {
  if (!dataValida(inicio) || !dataValida(fim)) return 0;
  const d = diferencaEmDias(inicio, fim);
  return d < 0 ? 0 : Math.max(d, 1);
}

/**
 * Divide o intervalo em meses de 30 dias, quinzenas de 15, semanas de 7 e dias avulsos.
 * É só uma sugestão: no modo manual a pessoa monta a composição à mão (e só lá entram meia diária e hora).
 * Mesma data inicial e final = 1 diária.
 *
 * Devolve null se a data final for anterior à inicial.
 */
export function comporPeriodo(inicio: string, fim: string): ComposicaoPeriodo | null {
  const totalDias = diasCobrados(inicio, fim);
  if (totalDias < 1) return null;

  const meses = Math.floor(totalDias / DIAS_NO_MES);
  let resto = totalDias % DIAS_NO_MES;
  const quinzenas = Math.floor(resto / DIAS_NA_QUINZENA);
  resto %= DIAS_NA_QUINZENA;
  return { totalDias, meses, quinzenas, semanas: Math.floor(resto / DIAS_NA_SEMANA), dias: resto % DIAS_NA_SEMANA };
}

/** Datas se sobrepõem (inclusive nas pontas): o dia da devolução também fica bloqueado. */
export function periodosSeSobrepoem(inicioA: string, fimA: string, inicioB: string, fimB: string): boolean {
  return inicioA <= fimB && inicioB <= fimA;
}

export function formatarDataIso(iso: string): string {
  const m = REGEX_DATA.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Horas cheias do dia ("00:00" a "23:00"): horários de retirada e da meia diária são sempre de hora em hora. */
export const HORAS_DO_DIA = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
/** Hora em que a meia diária termina: as do dia depois da primeira, até a meia-noite ("24:00"). */
export const HORAS_FIM_MEIA_DIARIA = [...HORAS_DO_DIA.slice(1), '24:00'];

/**
 * Meia diária é uma locação de um dia só em que se escolhe o período dentro das 24 horas ("08:00" às "14:00").
 * Devolve a mensagem de erro, ou null quando está tudo certo (inclusive quando não há meia diária).
 */
export function erroDaMeiaDiaria(inicio: string, fim: string, de: string | null, ate: string | null): string | null {
  if (de === null && ate === null) return null;
  if (de === null || ate === null) return 'Informe o início e o fim da meia diária.';
  if (inicio !== fim) return 'A meia diária vale só para locação de um dia (mesma data inicial e final).';
  if (!HORAS_DO_DIA.includes(de) || !HORAS_FIM_MEIA_DIARIA.includes(ate)) return 'Escolha horas cheias (de hora em hora).';
  if (ate <= de) return 'O fim da meia diária precisa ser depois do início.';
  return null;
}

/** "das 08:00 às 14:00". */
export const textoDaMeiaDiaria = (de: string, ate: string) => `das ${de} às ${ate}`;

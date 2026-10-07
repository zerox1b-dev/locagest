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

export interface ComposicaoPeriodo {
  totalDias: number;
  meses: number;
  semanas: number;
  dias: number;
}

/**
 * Divide o intervalo em meses de calendário (30 ou 31 dias, conforme o mês), semanas de 7 dias
 * e dias avulsos. É só uma sugestão: no modo manual a pessoa monta a composição à mão.
 * Os meses são sempre contados a partir da data inicial (não de mês em mês), para não "derivar"
 * quando o início cai no dia 29, 30 ou 31.
 *
 * Devolve null se a data final não for depois da inicial.
 */
export function comporPeriodo(inicio: string, fim: string): ComposicaoPeriodo | null {
  if (!dataValida(inicio) || !dataValida(fim)) return null;
  const totalDias = diferencaEmDias(inicio, fim);
  if (totalDias < 1) return null;

  let meses = 0;
  while (somarMeses(inicio, meses + 1) <= fim) meses++;

  const restante = diferencaEmDias(somarMeses(inicio, meses), fim);
  return { totalDias, meses, semanas: Math.floor(restante / 7), dias: restante % 7 };
}

/** Datas se sobrepõem (inclusive nas pontas): o dia da devolução também fica bloqueado. */
export function periodosSeSobrepoem(inicioA: string, fimA: string, inicioB: string, fimB: string): boolean {
  return inicioA <= fimB && inicioB <= fimA;
}

export function formatarDataIso(iso: string): string {
  const m = REGEX_DATA.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

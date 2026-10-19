import { comporPeriodo, PERIODOS, textoDaMeiaDiaria, type Controle, type Periodo, type PeriodoDoItem, type Precos, type UnidadeLivreDto } from '@locagest/shared';

/** Quantidade de cada período e o valor unitário (em centavos; null = ainda sem preço). */
export type ComposicaoForm = Record<Periodo, { quantidade: number; valor: number | null }>;

export interface ItemForm {
  chave: number;
  produtoId: number;
  nome: string;
  prefixo: string;
  quantidade: number;
  descontoCentavos: number | null;
  /** Automático: a composição acompanha as datas. Manual: a pessoa define quantos meses, quinzenas, semanas, dias, meias diárias e horas cobrar. */
  automatico: boolean;
  composicao: ComposicaoForm;
  disponivel: number;
  /** Só no contrato: produto por unidade escolhe unidades específicas (o patrimônio vai no texto). */
  controle?: Controle;
  unidades?: UnidadeLivreDto[];
}

/** Composição sugerida pelo calendário: meses de 30 dias, quinzenas, semanas e dias avulsos (meia diária e hora só no manual). */
export function composicaoAutomatica(inicio: string, fim: string, meiaDiaria = false): Record<Periodo, number> {
  // Locação de um dia com meia diária: no lugar da diária, 1 meia diária.
  if (meiaDiaria && inicio !== '' && inicio === fim) return { mensal: 0, quinzenal: 0, semanal: 0, diaria: 0, meia_diaria: 1, hora: 0 };
  const c = inicio && fim ? comporPeriodo(inicio, fim) : null;
  return {
    mensal: c?.meses ?? 0,
    quinzenal: c?.quinzenas ?? 0,
    semanal: c?.semanas ?? 0,
    diaria: c?.dias ?? 0,
    meia_diaria: 0,
    hora: 0,
  };
}

/** Verdadeiro quando as quantidades são exatamente as que o calendário sugere. */
export function composicaoEhAutomatica(composicao: ComposicaoForm, inicio: string, fim: string, meiaDiaria = false): boolean {
  const auto = composicaoAutomatica(inicio, fim, meiaDiaria);
  return PERIODOS.every((p) => composicao[p].quantidade === auto[p]);
}

/** A tabela de preços do produto é copiada para o item e pode ser editada ali, só para este orçamento. */
export function composicaoInicial(precos: Precos, inicio: string, fim: string, meiaDiaria = false): ComposicaoForm {
  const q = composicaoAutomatica(inicio, fim, meiaDiaria);
  return Object.fromEntries(PERIODOS.map((p) => [p, { quantidade: q[p], valor: precos[p] }])) as ComposicaoForm;
}

export function recalcularQuantidades(composicao: ComposicaoForm, inicio: string, fim: string, meiaDiaria = false): ComposicaoForm {
  const q = composicaoAutomatica(inicio, fim, meiaDiaria);
  return Object.fromEntries(PERIODOS.map((p) => [p, { ...composicao[p], quantidade: q[p] }])) as ComposicaoForm;
}

/** Períodos que viram linha no orçamento: só os que têm quantidade. */
export function periodosParaEnvio(composicao: ComposicaoForm): PeriodoDoItem[] {
  return PERIODOS.filter((p) => composicao[p].quantidade > 0).map((p) => ({
    periodo: p,
    quantidade: composicao[p].quantidade,
    // NaN (texto inválido digitado) segue para a validação, que recusa.
    valorUnitarioCentavos: composicao[p].valor ?? 0,
  }));
}

export function composicaoDePeriodos(periodos: PeriodoDoItem[]): ComposicaoForm {
  const base = Object.fromEntries(PERIODOS.map((p) => [p, { quantidade: 0, valor: null }])) as ComposicaoForm;
  for (const p of periodos) base[p.periodo] = { quantidade: p.quantidade, valor: p.valorUnitarioCentavos };
  return base;
}

const plural = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

/** Texto do período para o Resumo: "15 dias = 2 semanas + 1 dia", ou "1 meia diária, das 08:00 às 14:00". Vazio sem datas válidas. */
export function textoDoPeriodo(inicio: string, fim: string, meia: { de: string; ate: string } | null): string | null {
  if (meia && inicio !== '' && inicio === fim) return `1 meia diária, ${textoDaMeiaDiaria(meia.de, meia.ate)}`;
  const c = inicio !== '' && fim !== '' ? comporPeriodo(inicio, fim) : null;
  if (!c) return null;
  const partes = [
    c.meses > 0 && plural(c.meses, 'mês', 'meses'),
    c.quinzenas > 0 && plural(c.quinzenas, 'quinzena', 'quinzenas'),
    c.semanas > 0 && plural(c.semanas, 'semana', 'semanas'),
    c.dias > 0 && plural(c.dias, 'dia', 'dias'),
  ].filter(Boolean);
  return `${plural(c.totalDias, 'dia', 'dias')} = ${partes.join(' + ')}`;
}

import { comporPeriodo, PERIODOS, type Controle, type Periodo, type PeriodoDoItem, type Precos, type UnidadeLivreDto } from '@locagest/shared';

/** Quantidade de cada período e o valor unitário (em centavos; null = ainda sem preço). */
export type ComposicaoForm = Record<Periodo, { quantidade: number; valor: number | null }>;

export interface ItemForm {
  chave: number;
  produtoId: number;
  nome: string;
  prefixo: string;
  quantidade: number;
  descontoCentavos: number | null;
  /** Automático: a composição acompanha as datas. Manual: a pessoa define quantos meses, semanas e dias cobrar. */
  automatico: boolean;
  composicao: ComposicaoForm;
  disponivel: number;
  /** Só no contrato: produto por unidade escolhe unidades específicas (o patrimônio vai no texto). */
  controle?: Controle;
  unidades?: UnidadeLivreDto[];
}

/** Composição sugerida pelo calendário: meses de calendário, semanas de 7 dias e dias avulsos. */
export function composicaoAutomatica(inicio: string, fim: string): Record<Periodo, number> {
  const c = inicio && fim ? comporPeriodo(inicio, fim) : null;
  return { mensal: c?.meses ?? 0, semanal: c?.semanas ?? 0, diaria: c?.dias ?? 0 };
}

/** A tabela de preços do produto é copiada para o item e pode ser editada ali, só para este orçamento. */
export function composicaoInicial(precos: Precos, inicio: string, fim: string): ComposicaoForm {
  const q = composicaoAutomatica(inicio, fim);
  return {
    mensal: { quantidade: q.mensal, valor: precos.mensal },
    semanal: { quantidade: q.semanal, valor: precos.semanal },
    diaria: { quantidade: q.diaria, valor: precos.diaria },
  };
}

export function recalcularQuantidades(composicao: ComposicaoForm, inicio: string, fim: string): ComposicaoForm {
  const q = composicaoAutomatica(inicio, fim);
  return {
    mensal: { ...composicao.mensal, quantidade: q.mensal },
    semanal: { ...composicao.semanal, quantidade: q.semanal },
    diaria: { ...composicao.diaria, quantidade: q.diaria },
  };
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
  const base: ComposicaoForm = {
    mensal: { quantidade: 0, valor: null },
    semanal: { quantidade: 0, valor: null },
    diaria: { quantidade: 0, valor: null },
  };
  for (const p of periodos) base[p.periodo] = { quantidade: p.quantidade, valor: p.valorUnitarioCentavos };
  return base;
}

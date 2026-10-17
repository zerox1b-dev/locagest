import { z } from 'zod';

/** Colunas da grade da tela inicial. */
export const COLUNAS_INICIO = 12;
/** Limite de linhas da grade, só para rejeitar entrada absurda. */
export const LINHAS_MAXIMAS_INICIO = 60;

export const BLOCOS_INICIO = ['contratos', 'resumo', 'grafico', 'estoque', 'orcamentos', 'manutencao'] as const;
export type BlocoInicio = (typeof BLOCOS_INICIO)[number];

export const ROTULO_BLOCO_INICIO: Record<BlocoInicio, string> = {
  contratos: 'Contratos',
  resumo: 'Resumo do mês',
  grafico: 'Contratos ativos',
  estoque: 'Estoque',
  orcamentos: 'Orçamentos recentes',
  manutencao: 'Em manutenção',
};

/** Menor tamanho (em colunas e linhas da grade) em que o conteúdo de cada bloco ainda cabe. */
export const TAMANHO_MINIMO_INICIO: Record<BlocoInicio, { w: number; h: number }> = {
  contratos: { w: 6, h: 5 },
  resumo: { w: 6, h: 3 },
  grafico: { w: 4, h: 4 },
  estoque: { w: 3, h: 4 },
  orcamentos: { w: 4, h: 4 },
  manutencao: { w: 3, h: 3 },
};

export interface ItemLayoutInicio {
  k: BlocoInicio;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Arranjo de instalação. O administrador pode trocar o padrão e cada pessoa monta o seu. */
export const LAYOUT_INICIO_PADRAO: readonly ItemLayoutInicio[] = [
  { k: 'contratos', x: 0, y: 0, w: 12, h: 7 },
  { k: 'resumo', x: 0, y: 7, w: 12, h: 3 },
  { k: 'grafico', x: 0, y: 10, w: 8, h: 6 },
  { k: 'estoque', x: 8, y: 10, w: 4, h: 6 },
  { k: 'orcamentos', x: 0, y: 16, w: 7, h: 5 },
  { k: 'manutencao', x: 7, y: 16, w: 5, h: 5 },
];

const inteiro = (min: number, max: number) => z.number().int().min(min).max(max);

export const layoutInicioSchema = z
  .array(
    z.object({
      k: z.enum(BLOCOS_INICIO),
      x: inteiro(0, COLUNAS_INICIO - 1),
      y: inteiro(0, LINHAS_MAXIMAS_INICIO),
      w: inteiro(1, COLUNAS_INICIO),
      h: inteiro(1, LINHAS_MAXIMAS_INICIO),
    }),
  )
  .max(BLOCOS_INICIO.length)
  .superRefine((itens, ctx) => {
    const vistos = new Set<string>();
    itens.forEach((it, i) => {
      if (vistos.has(it.k)) ctx.addIssue({ code: 'custom', message: 'Bloco repetido.', path: [i, 'k'] });
      vistos.add(it.k);
      const min = TAMANHO_MINIMO_INICIO[it.k];
      if (it.w < min.w || it.h < min.h) ctx.addIssue({ code: 'custom', message: 'Bloco menor que o tamanho mínimo.', path: [i] });
      if (it.x + it.w > COLUNAS_INICIO) ctx.addIssue({ code: 'custom', message: 'Bloco fora da grade.', path: [i, 'x'] });
      for (let j = 0; j < i; j++) {
        const o = itens[j]!;
        if (it.x < o.x + o.w && it.x + it.w > o.x && it.y < o.y + o.h && it.y + it.h > o.y) {
          ctx.addIssue({ code: 'custom', message: 'Blocos sobrepostos.', path: [i] });
        }
      }
    });
  });

/** Devolve o arranjo se for válido; qualquer problema vira `null` (quem lê cai no padrão). */
export function interpretarLayoutInicio(bruto: unknown): ItemLayoutInicio[] | null {
  const r = layoutInicioSchema.safeParse(bruto);
  return r.success ? r.data : null;
}

export interface InicioLayoutDto {
  layout: ItemLayoutInicio[];
  /** A pessoa montou o próprio arranjo (senão vale o padrão do administrador ou o de instalação). */
  personalizado: boolean;
  /** O padrão em vigor foi definido pelo administrador (senão é o de instalação). */
  padraoDoAdministrador: boolean;
}

export interface InicioResumoDto {
  mes: {
    /** "AAAA-MM". */
    referencia: string;
    /** Contratos gerados no mês (rascunhos e cancelados ficam de fora). */
    valorContratadoCentavos: number;
    valorMesAnteriorCentavos: number;
    orcamentosAprovados: number;
    orcamentosAprovadosMesAnterior: number;
    /** Orçamentos gerados que ainda aguardam resposta. */
    orcamentosEmAberto: number;
    /** Reservas ativas que expiram nos próximos 5 dias. */
    reservasAExpirar: number;
  };
  /** Contratos ativos no fim de cada um dos últimos 12 meses (o último é o mês corrente, até hoje). */
  contratosAtivosPorMes: { mes: string; total: number }[];
  estoque: { disponivel: number; locado: number; reservado: number; manutencao: number };
  orcamentosRecentes: {
    id: number;
    numero: string;
    clienteNome: string;
    totalCentavos: number;
    status: 'rascunho' | 'gerado' | 'aprovado' | 'recusado' | 'expirado';
    /** Só em orçamento aprovado com reserva ativa. */
    reservaAteEm: string | null;
    diasParaReserva: number | null;
  }[];
  manutencao: { codigo: string; nome: string; detalhe: string | null }[];
}

/** Janela, em dias, para avisar que a reserva de um orçamento aprovado está acabando. */
export const DIAS_RESERVA_A_EXPIRAR = 5;

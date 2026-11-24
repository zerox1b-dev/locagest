import { z } from 'zod';
import { paginacaoSchema } from './paginacao';
import { dataValida, diferencaEmDias } from './periodo';
import { PREFIXO_REGEX } from './prefixo';

export const CONTROLES = ['unidade', 'quantidade'] as const;
export type Controle = (typeof CONTROLES)[number];

/** Do maior para o menor: é a ordem de exibição e de soma dos períodos. */
export const PERIODOS = ['mensal', 'quinzenal', 'semanal', 'diaria', 'meia_diaria', 'hora'] as const;
export type Periodo = (typeof PERIODOS)[number];
export const ROTULO_PERIODO: Record<Periodo, string> = {
  mensal: 'Mensal',
  quinzenal: 'Quinzenal',
  semanal: 'Semanal',
  diaria: 'Diária',
  meia_diaria: 'Meia diária',
  hora: 'Hora',
};
/** Sufixo do preço ("R$ 10,00 / hora") e nome do período no singular e no plural. */
export const NOME_PERIODO: Record<Periodo, [string, string]> = {
  mensal: ['mês', 'meses'],
  quinzenal: ['quinzena', 'quinzenas'],
  semanal: ['semana', 'semanas'],
  diaria: ['dia', 'dias'],
  meia_diaria: ['meia diária', 'meias diárias'],
  hora: ['hora', 'horas'],
};
/** Períodos que o modo automático sugere; meia diária e hora só entram no modo manual. */
export const PERIODOS_AUTOMATICOS = ['mensal', 'quinzenal', 'semanal', 'diaria'] as const satisfies readonly Periodo[];
export const TEXTO_PERIODOS = 'mensal, quinzenal, semanal, diária, meia diária ou hora';

export const ESTADOS_UNIDADE = ['ativo', 'manutencao', 'baixa'] as const;
export type EstadoUnidade = (typeof ESTADOS_UNIDADE)[number];
export const ROTULO_ESTADO: Record<EstadoUnidade, string> = {
  ativo: 'Ativo',
  manutencao: 'Em manutenção',
  baixa: 'Baixa',
};

export const TIPOS_AJUSTE = ['manutencao', 'baixa', 'ativo'] as const;
export type TipoAjuste = (typeof TIPOS_AJUSTE)[number];
export const ROTULO_AJUSTE: Record<TipoAjuste, string> = {
  manutencao: 'Enviado para manutenção',
  baixa: 'Baixa',
  ativo: 'Voltou da manutenção',
};

const texto = (max: number, mensagem: string) => z.string().trim().max(max, mensagem);
const textoOpcional = (max: number, mensagem: string) =>
  texto(max, mensagem)
    .nullish()
    .transform((v) => (v ? v : null));

// ---------- Categorias ----------

export const categoriaSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome da categoria.').max(60, 'O nome é longo demais.'),
});
export type CategoriaInput = z.infer<typeof categoriaSchema>;

export interface CategoriaDto {
  id: number;
  nome: string;
  produtos: number;
}

// ---------- Produtos ----------

const centavos = z
  .number('Informe um valor válido.')
  .int('Informe um valor válido.')
  .positive('O valor precisa ser maior que zero.')
  .max(100_000_000_00, 'O valor é alto demais.');

const precoOpcional = centavos.nullish().transform((v) => v ?? null);
export const precosSchema = z.object({
  mensal: precoOpcional,
  quinzenal: precoOpcional,
  semanal: precoOpcional,
  diaria: precoOpcional,
  meia_diaria: precoOpcional,
  hora: precoOpcional,
});
export type PrecosInput = z.infer<typeof precosSchema>;
export type Precos = Record<Periodo, number | null>;

const prefixo = z
  .string()
  .trim()
  .toUpperCase()
  .regex(PREFIXO_REGEX, 'Use de 2 a 5 letras ou números, começando por letra (ex.: NOT).');

const camposProduto = {
  nome: z.string().trim().min(2, 'Informe o nome do produto.').max(120, 'O nome é longo demais.'),
  categoriaId: z.number().int().positive().nullish().transform((v) => v ?? null),
  marca: textoOpcional(60, 'A marca é longa demais.'),
  descricao: textoOpcional(1000, 'A descrição é longa demais.'),
  observacoes: textoOpcional(2000, 'As observações são longas demais.'),
  prefixo,
  precos: precosSchema,
  ativo: z.boolean().default(true),
};

export const criarProdutoSchema = z
  .object({
    ...camposProduto,
    controle: z.enum(CONTROLES, 'Escolha como o produto é controlado.'),
    patrimoniado: z.boolean().default(false),
    quantidadeTotal: z.number().int().min(0, 'A quantidade não pode ser negativa.').max(1_000_000).default(0),
  })
  .superRefine((p, ctx) => {
    if (p.controle === 'quantidade' && p.patrimoniado) {
      ctx.addIssue({
        code: 'custom',
        path: ['patrimoniado'],
        message: 'Patrimônio só vale para produtos controlados por unidade.',
      });
    }
  });
export type CriarProdutoInput = z.infer<typeof criarProdutoSchema>;

/** O controle (unidade ou quantidade) não muda depois do cadastro. */
export const editarProdutoSchema = z.object({
  ...camposProduto,
  patrimoniado: z.boolean().default(false),
  quantidadeTotal: z.number().int().min(0, 'A quantidade não pode ser negativa.').max(1_000_000).default(0),
});
export type EditarProdutoInput = z.infer<typeof editarProdutoSchema>;

export const listarProdutosSchema = paginacaoSchema.extend({
  busca: z.string().trim().max(80).optional(),
  categoriaId: z.coerce.number().int().positive().optional(),
  controle: z.enum(CONTROLES).optional(),
  situacao: z.enum(['ativos', 'inativos', 'todos']).default('ativos'),
  ordem: z.enum(['nome', 'codigo', 'categoria']).default('nome'),
  direcao: z.enum(['asc', 'desc']).default('asc'),
  disponivelDe: z.string().optional(),
  disponivelAte: z.string().optional(),
}).superRefine((p, ctx) => {
  const temInicio = p.disponivelDe !== undefined;
  const temFim = p.disponivelAte !== undefined;
  if (temInicio !== temFim) {
    ctx.addIssue({ code: 'custom', path: [temInicio ? 'disponivelAte' : 'disponivelDe'], message: 'Informe a data inicial e final da faixa.' });
  }
  if (temInicio && temFim) {
    const inicioValida = /^\d{4}-\d{2}-\d{2}$/.test(p.disponivelDe!) && dataValida(p.disponivelDe!);
    const fimValido = /^\d{4}-\d{2}-\d{2}$/.test(p.disponivelAte!) && dataValida(p.disponivelAte!);
    if (!inicioValida) ctx.addIssue({ code: 'custom', path: ['disponivelDe'], message: 'Informe uma data inicial válida.' });
    if (!fimValido) ctx.addIssue({ code: 'custom', path: ['disponivelAte'], message: 'Informe uma data final válida.' });
    if (inicioValida && fimValido && diferencaEmDias(p.disponivelDe!, p.disponivelAte!) < 0) {
      ctx.addIssue({ code: 'custom', path: ['disponivelAte'], message: 'A data final não pode ser antes da inicial.' });
    }
  }
});
export type ListarProdutosParams = z.infer<typeof listarProdutosSchema>;

export interface EstoqueResumo {
  /** Unidades cadastradas (por unidade) ou quantidade total (por quantidade). */
  total: number;
  /** Disponíveis no estoque, antes de descontar reservas e contratos. */
  ativas: number;
  manutencao: number;
  baixa: number;
}

export interface ProdutoDto {
  id: number;
  prefixo: string;
  nome: string;
  categoriaId: number | null;
  categoriaNome: string | null;
  marca: string | null;
  descricao: string | null;
  observacoes: string | null;
  controle: Controle;
  patrimoniado: boolean;
  quantidadeTotal: number;
  ativo: boolean;
  temFoto: boolean;
  precos: Precos;
  estoque: EstoqueResumo;
  /** Disponível na faixa consultada; presente somente com `disponivelDe` e `disponivelAte`. */
  disponivelNaFaixa?: number;
  /** O prefixo só pode mudar enquanto não existe nenhuma unidade. */
  prefixoTravado: boolean;
  /** Vinculado a orçamento ou contrato: não pode ser excluído, só baixado ou desativado. */
  vinculado: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

// ---------- Unidades ----------

const patrimonio = z
  .string()
  .trim()
  .max(40, 'O patrimônio é longo demais.')
  .nullish()
  .transform((v) => (v ? v : null));

export const criarUnidadesSchema = z.object({
  unidades: z
    .array(
      z.object({
        patrimonio,
        observacoes: textoOpcional(500, 'As observações são longas demais.'),
      }),
    )
    .min(1, 'Informe ao menos uma unidade.')
    .max(200, 'Cadastre no máximo 200 unidades de uma vez.'),
});
export type CriarUnidadesInput = z.infer<typeof criarUnidadesSchema>;

export const editarUnidadeSchema = z.object({
  patrimonio,
  estado: z.enum(ESTADOS_UNIDADE),
  observacoes: textoOpcional(500, 'As observações são longas demais.'),
});
export type EditarUnidadeInput = z.infer<typeof editarUnidadeSchema>;

export const listarUnidadesSchema = paginacaoSchema.extend({
  busca: z.string().trim().max(60).optional(),
  estado: z.enum(ESTADOS_UNIDADE).optional(),
});
export type ListarUnidadesParams = z.infer<typeof listarUnidadesSchema>;

export const MAX_EXCLUIR_UNIDADES = 1000;

/** Exclusão em lote: ou uma lista de unidades, ou todas as que batem com o filtro da tela (busca e estado). */
export const excluirUnidadesSchema = z
  .object({
    ids: z.array(z.number().int().positive()).min(1).max(MAX_EXCLUIR_UNIDADES).optional(),
    filtro: z
      .object({
        busca: z.string().trim().max(60).optional(),
        estado: z.enum(ESTADOS_UNIDADE).optional(),
      })
      .optional(),
  })
  .refine((v) => (v.ids === undefined) !== (v.filtro === undefined), {
    message: 'Informe as unidades ou o filtro, não os dois.',
  });
export type ExcluirUnidadesInput = z.infer<typeof excluirUnidadesSchema>;

export interface ExclusaoUnidadesDto {
  excluidas: number;
  /** Códigos das unidades que ficaram porque estão em contrato (para dar baixa). */
  vinculadas: string[];
}

export interface UnidadeDto {
  id: number;
  produtoId: number;
  codigo: string;
  patrimonio: string | null;
  estado: EstadoUnidade;
  observacoes: string | null;
  vinculada: boolean;
  criadoEm: string;
}

// ---------- Ajustes de estoque (produtos por quantidade) ----------

export const criarAjusteSchema = z.object({
  tipo: z.enum(TIPOS_AJUSTE),
  quantidade: z
    .number('Informe a quantidade.')
    .int('A quantidade precisa ser um número inteiro.')
    .min(1, 'A quantidade precisa ser maior que zero.')
    .max(1_000_000),
  observacoes: textoOpcional(500, 'As observações são longas demais.'),
});
export type CriarAjusteInput = z.infer<typeof criarAjusteSchema>;

export interface AjusteDto {
  id: number;
  produtoId: number;
  tipo: TipoAjuste;
  quantidade: number;
  observacoes: string | null;
  criadoPor: string;
  criadoEm: string;
}

/** Completa a tabela de preços com null nos períodos sem valor. */
export function montarPrecos(definidos: Partial<Record<Periodo, number>>): Precos {
  return Object.fromEntries(PERIODOS.map((p) => [p, definidos[p] ?? null])) as Precos;
}

/** Nome do produto com a marca ao lado, quando existe ("Furadeira de impacto - Makita"). */
export const nomeComMarca = (nome: string, marca: string | null | undefined) => (marca ? `${nome} - ${marca}` : nome);

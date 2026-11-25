import { z } from 'zod';
import type { ClienteResumoDto } from './clientes';
import type { StatusContrato } from './contratos';
import { paginacaoSchema } from './paginacao';
import { dataValida, diferencaEmDias, erroDaMeiaDiaria } from './periodo';
import { PERIODOS, type Controle, type Periodo } from './produtos';

export const STATUS_ORCAMENTO = ['rascunho', 'gerado', 'aprovado', 'recusado', 'expirado'] as const;
export type StatusOrcamento = (typeof STATUS_ORCAMENTO)[number];
export const ROTULO_STATUS_ORCAMENTO: Record<StatusOrcamento, string> = {
  rascunho: 'Rascunho',
  gerado: 'Gerado',
  aprovado: 'Aprovado',
  recusado: 'Recusado',
  expirado: 'Expirado',
};

// ---------- Cálculo (centavos, sem arredondamento) ----------

export interface PeriodoDoItem {
  periodo: Periodo;
  quantidade: number;
  valorUnitarioCentavos: number;
}

export interface ItemParaCalculo {
  quantidade: number;
  descontoCentavos: number;
  periodos: PeriodoDoItem[];
}

/** Valor de uma unidade do produto pelo período todo: soma(períodos × valor). */
export function valorPorUnidade(periodos: PeriodoDoItem[]): number {
  return periodos.reduce((soma, p) => soma + p.quantidade * p.valorUnitarioCentavos, 0);
}

export const subtotalDoItem = (item: ItemParaCalculo) => item.quantidade * valorPorUnidade(item.periodos);

/** Total do item = quantidade × soma(períodos × valor) − desconto do item. */
export const totalDoItem = (item: ItemParaCalculo) => subtotalDoItem(item) - item.descontoCentavos;

export interface TotaisOrcamento {
  subtotalCentavos: number;
  descontoCentavos: number;
  /** Deslocamento de entrega e retirada, somado ao total depois do desconto. */
  entregaCentavos: number;
  totalCentavos: number;
}

/** Subtotal = soma dos itens (já com o desconto de cada um); total = subtotal − desconto do orçamento + deslocamento de entrega e retirada. */
export function totaisDoOrcamento(itens: ItemParaCalculo[], descontoCentavos: number, entregaCentavos = 0): TotaisOrcamento {
  const subtotalCentavos = itens.reduce((soma, i) => soma + totalDoItem(i), 0);
  return { subtotalCentavos, descontoCentavos, entregaCentavos, totalCentavos: subtotalCentavos - descontoCentavos + entregaCentavos };
}

// ---------- Entrada ----------

const data = z.string().refine(dataValida, 'Informe uma data válida.');
const centavos = (maximo = 100_000_000_00) =>
  z
    .number('Informe um valor válido.')
    .int('Informe um valor válido.')
    .min(0, 'O valor não pode ser negativo.')
    .max(maximo, 'O valor é alto demais.');

export const periodoDoItemSchema = z.object({
  periodo: z.enum(PERIODOS),
  quantidade: z.number().int('Informe um número inteiro.').min(1, 'Use pelo menos 1.').max(1200, 'Quantidade alta demais.'),
  valorUnitarioCentavos: centavos(),
});

export const itemOrcamentoSchema = z
  .object({
    produtoId: z.number().int().positive(),
    quantidade: z.number('Informe a quantidade.').int('A quantidade precisa ser inteira.').min(1, 'A quantidade precisa ser ao menos 1.').max(100_000),
    descontoCentavos: centavos().default(0),
    periodos: z.array(periodoDoItemSchema).max(PERIODOS.length),
  })
  .superRefine((item, ctx) => {
    const usados = item.periodos.map((p) => p.periodo);
    if (new Set(usados).size !== usados.length) {
      ctx.addIssue({ code: 'custom', path: ['periodos'], message: 'Cada período só pode aparecer uma vez.' });
    }
  });
export type ItemOrcamentoInput = z.output<typeof itemOrcamentoSchema>;

export const salvarOrcamentoSchema = z
  .object({
    clienteId: z.number('Escolha o cliente.').int().positive('Escolha o cliente.'),
    validadeAte: data,
    inicioPrevisto: data,
    fimPrevisto: data,
    observacoes: z
      .string()
      .trim()
      .max(2000, 'As observações são longas demais.')
      .nullish()
      .transform((v) => (v ? v : null)),
    /** Meia diária (só em locação de um dia): período escolhido dentro das 24 horas. */
    meiaDiariaDe: z.string().nullish().transform((v) => v ?? null),
    meiaDiariaAte: z.string().nullish().transform((v) => v ?? null),
    descontoCentavos: centavos().default(0),
    /** Deslocamento de entrega e retirada (só o valor; vale 0 quando não há entrega). */
    entregaCentavos: centavos().default(0),
    itens: z.array(itemOrcamentoSchema).max(200, 'Use no máximo 200 itens.'),
  })
  .superRefine((o, ctx) => {
    if (dataValida(o.inicioPrevisto) && dataValida(o.fimPrevisto) && diferencaEmDias(o.inicioPrevisto, o.fimPrevisto) < 0) {
      ctx.addIssue({ code: 'custom', path: ['fimPrevisto'], message: 'A data final não pode ser antes da inicial.' });
    }
    const erroMeia = erroDaMeiaDiaria(o.inicioPrevisto, o.fimPrevisto, o.meiaDiariaDe, o.meiaDiariaAte);
    if (erroMeia) ctx.addIssue({ code: 'custom', path: ['meiaDiariaDe'], message: erroMeia });
    const produtos = o.itens.map((i) => i.produtoId);
    if (new Set(produtos).size !== produtos.length) {
      ctx.addIssue({ code: 'custom', path: ['itens'], message: 'Cada produto aparece uma vez só; ajuste a quantidade.' });
    }
  });
export type SalvarOrcamentoInput = z.output<typeof salvarOrcamentoSchema>;

export const listarOrcamentosSchema = paginacaoSchema.extend({
  busca: z.string().trim().max(80).optional(),
  status: z.enum(STATUS_ORCAMENTO).optional(),
  clienteId: z.coerce.number().int().positive().optional(),
  /** Arquivados saem da lista normal; essa opção mostra só eles. */
  arquivo: z.enum(['ativos', 'arquivados']).default('ativos'),
  ordem: z.enum(['recentes', 'numero', 'validade']).default('recentes'),
  direcao: z.enum(['asc', 'desc']).default('desc'),
});
export type ListarOrcamentosParams = z.infer<typeof listarOrcamentosSchema>;

export const consultaDisponibilidadeSchema = paginacaoSchema.extend({
  inicio: data,
  fim: data,
  busca: z.string().trim().max(80).optional(),
  /** Ao editar um orçamento, ele não "bloqueia" a si mesmo. */
  ignorarOrcamentoId: z.coerce.number().int().positive().optional(),
  /** Ao editar um contrato, ele também não bloqueia a si mesmo. */
  ignorarContratoId: z.coerce.number().int().positive().optional(),
});
export type ConsultaDisponibilidadeParams = z.infer<typeof consultaDisponibilidadeSchema>;

// ---------- Saída ----------

export interface ItemOrcamentoDto {
  id: number;
  produtoId: number;
  /** Nome do produto (a marca vem separada em `produtoMarca`; nomeComMarca junta os dois para busca e seletores). */
  produtoNome: string;
  produtoMarca: string | null;
  produtoPrefixo: string;
  /** Produto por unidade ou por quantidade (no contrato, o por unidade escolhe unidades específicas). */
  controle: Controle;
  quantidade: number;
  descontoCentavos: number;
  periodos: PeriodoDoItem[];
  subtotalCentavos: number;
  totalCentavos: number;
}

export interface DocumentoGeradoDto {
  id: number;
  versao: number;
  geradoEm: string;
  geradoPor: string;
  tamanhoBytes: number | null;
  /** A mais recente fica em destaque; as anteriores ficam no histórico. */
  atual: boolean;
}

export interface ReservaDto {
  /** Há reserva segurando estoque agora. */
  ativa: boolean;
  /** Data limite (inclusive) da reserva, quando aprovado. */
  ate: string | null;
  /** Liberada à mão antes do prazo. */
  liberadaEm: string | null;
}

export interface OrcamentoResumoDto {
  id: number;
  numero: string;
  /** Situação para mostrar: um orçamento gerado com a validade vencida aparece como expirado. */
  status: StatusOrcamento;
  clienteId: number;
  clienteNome: string;
  validadeAte: string;
  inicioPrevisto: string;
  fimPrevisto: string;
  totalCentavos: number;
  criadoEm: string;
  reserva: ReservaDto;
  /** Quando foi arquivado (some da lista normal; não muda o status). */
  arquivadoEm: string | null;
}

/** Orçamento só é arquivado em rascunho ou em estado final: recusado, expirado ou aprovado que já virou contrato. */
export const orcamentoPodeArquivar = (status: StatusOrcamento, temContrato: boolean) =>
  status === 'rascunho' || status === 'recusado' || status === 'expirado' || (status === 'aprovado' && temContrato);

export interface OrcamentoDto extends OrcamentoResumoDto {
  /** Meia diária (locação de um dia): período dentro das 24 horas, de hora em hora. */
  meiaDiariaDe: string | null;
  meiaDiariaAte: string | null;
  cliente: ClienteResumoDto;
  observacoes: string | null;
  subtotalCentavos: number;
  descontoCentavos: number;
  /** Deslocamento de entrega e retirada, somado ao total. */
  entregaCentavos: number;
  itens: ItemOrcamentoDto[];
  documentos: DocumentoGeradoDto[];
  aprovadoEm: string | null;
  /** Contrato gerado a partir deste orçamento (o mais recente que não foi cancelado). */
  contrato: { id: number; numero: string; status: StatusContrato } | null;
  criadoPor: string;
  atualizadoEm: string;
}

/** Produto na lista de escolha, com quantos estão livres no período. */
export interface ProdutoDisponivelDto {
  id: number;
  nome: string;
  prefixo: string;
  marca: string | null;
  categoriaNome: string | null;
  controle: 'unidade' | 'quantidade';
  temFoto: boolean;
  atualizadoEm: string;
  precos: Record<Periodo, number | null>;
  /** Quantidade livre no período escolhido (já descontadas reservas e contratos). */
  disponivel: number;
  /** Estoque físico utilizável (ativo, fora manutenção e baixa). */
  emEstoque: number;
}

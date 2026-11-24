import { z } from 'zod';
import type { ClienteResumoDto } from './clientes';
import { somenteDigitos, validarCpf } from './documentos';
import { valorPorExtenso } from './extenso';
import { formatarReais } from './dinheiro';
import type { DocumentoGeradoDto, PeriodoDoItem } from './orcamentos';
import { periodoDoItemSchema } from './orcamentos';
import { paginacaoSchema } from './paginacao';
import { dataValida, diferencaEmDias, erroDaMeiaDiaria, HORAS_DO_DIA } from './periodo';
import { PERIODOS, type Controle, type EstadoUnidade } from './produtos';

export const STATUS_CONTRATO = ['rascunho', 'gerado', 'ativo', 'encerrado', 'cancelado'] as const;
export type StatusContrato = (typeof STATUS_CONTRATO)[number];
export const ROTULO_STATUS_CONTRATO: Record<StatusContrato, string> = {
  rascunho: 'Rascunho',
  gerado: 'Aguardando assinatura',
  ativo: 'Ativo',
  encerrado: 'Encerrado',
  cancelado: 'Cancelado',
};

export const MULTA_TIPOS = ['percentual', 'valor'] as const;
export type MultaTipo = (typeof MULTA_TIPOS)[number];

// ---------- Percentuais em pontos-base (centésimos de ponto percentual: 50% = 5000) ----------

const MAX_PERCENTUAL_BP = 100_000; // 1000%

/** 5000 -> "50%", 150 -> "1,5%", 25 -> "0,25%". */
export function formatarPercentualBp(bp: number): string {
  return `${bpParaCampo(bp)}%`;
}

/** 5000 -> "50", 150 -> "1,5" (para preencher um campo de edição). */
export function bpParaCampo(bp: number): string {
  const inteiro = Math.floor(bp / 100);
  const resto = bp % 100;
  if (resto === 0) return String(inteiro);
  return `${inteiro},${String(resto).padStart(2, '0').replace(/0$/, '')}`;
}

/** Lê o que a pessoa digitou ("50", "1,5", "0,25", "2%") e devolve pontos-base; null se inválido. */
export function percentualParaBp(texto: string): number | null {
  const limpo = texto.replace(/%/g, '').trim();
  if (!/^\d+([.,]\d{1,2})?$/.test(limpo)) return null;
  const [inteiro = '0', decimal = ''] = limpo.replace(',', '.').split('.');
  const bp = Number(inteiro) * 100 + Number(decimal.padEnd(2, '0'));
  return Number.isSafeInteger(bp) ? bp : null;
}

/** Parte de um valor em centavos, arredondada para o centavo mais próximo. */
export const percentualDoValor = (centavos: number, bp: number) => Math.round((centavos * bp) / 10_000);

// ---------- Condições (multa, juros, caução) ----------

/** Horas cheias para a retirada do material ("00:00" a "23:00"): o horário é sempre de hora em hora. */
export const HORAS_RETIRADA = HORAS_DO_DIA;

export interface CondicoesContrato {
  /** Hora combinada para retirar o material, de hora em hora ("09:00"); vazio = não informada. */
  retiradaHora: string | null;
  multaTipo: MultaTipo | null;
  /** Percentual: pontos-base (50% = 5000). Valor: centavos. */
  multaValor: number | null;
  /** Juros de mora ao mês, em pontos-base (2% = 200). */
  jurosMoraBp: number | null;
  caucaoCentavos: number | null;
  caucaoCondicoes: string | null;
  condicoesExtras: string | null;
  observacoes: string | null;
}

/** Texto da multa para o contrato; vazio some do texto. */
export function descreverMulta(tipo: MultaTipo | null, valor: number | null): string | null {
  if (!tipo || !valor) return null;
  return tipo === 'percentual' ? `${formatarPercentualBp(valor)} do valor do contrato` : `${formatarReais(valor)} (${valorPorExtenso(valor)})`;
}

export function descreverJuros(bp: number | null): string | null {
  return bp ? `${formatarPercentualBp(bp)} ao mês` : null;
}

export function descreverCaucao(centavos: number | null): string | null {
  return centavos ? `${formatarReais(centavos)} (${valorPorExtenso(centavos)})` : null;
}

/** Padrões de instalação das condições (o cliente define os finais em Configurações). */
export interface PadroesCondicoes {
  multaPercentualBp: number;
  jurosMoraBp: number;
  caucaoPercentualBp: number;
}

/** Condições sugeridas para um contrato, calculadas sobre o total dele. */
export function condicoesPadrao(padroes: PadroesCondicoes, totalCentavos: number): CondicoesContrato {
  return {
    retiradaHora: null,
    multaTipo: padroes.multaPercentualBp > 0 ? 'percentual' : null,
    multaValor: padroes.multaPercentualBp > 0 ? padroes.multaPercentualBp : null,
    jurosMoraBp: padroes.jurosMoraBp > 0 ? padroes.jurosMoraBp : null,
    caucaoCentavos: padroes.caucaoPercentualBp > 0 ? percentualDoValor(totalCentavos, padroes.caucaoPercentualBp) || null : null,
    caucaoCondicoes: null,
    condicoesExtras: null,
    observacoes: null,
  };
}

const texto = (max: number, mensagem: string) =>
  z
    .string()
    .trim()
    .max(max, mensagem)
    .nullish()
    .transform((v) => (v ? v : null));

const centavos = z
  .number('Informe um valor válido.')
  .int('Informe um valor válido.')
  .min(0, 'O valor não pode ser negativo.')
  .max(100_000_000_00, 'O valor é alto demais.');

export const condicoesContratoSchema = z
  .object({
    retiradaHora: z
      .string()
      .refine((h) => HORAS_RETIRADA.includes(h), 'Escolha uma hora cheia (de hora em hora).')
      .nullish()
      .transform((v) => v ?? null),
    multaTipo: z.enum(MULTA_TIPOS).nullish().transform((v) => v ?? null),
    multaValor: centavos.nullish().transform((v) => v ?? null),
    jurosMoraBp: z
      .number('Informe um percentual válido.')
      .int()
      .min(0, 'O percentual não pode ser negativo.')
      .max(10_000, 'Os juros não podem passar de 100% ao mês.')
      .nullish()
      .transform((v) => v ?? null),
    caucaoCentavos: centavos.nullish().transform((v) => v ?? null),
    caucaoCondicoes: texto(500, 'O texto é longo demais.'),
    condicoesExtras: texto(2000, 'O texto é longo demais.'),
    observacoes: texto(2000, 'As observações são longas demais.'),
  })
  .superRefine((c, ctx) => {
    if (c.multaTipo === null && c.multaValor !== null && c.multaValor > 0) {
      ctx.addIssue({ code: 'custom', path: ['multaTipo'], message: 'Escolha se a multa é percentual ou em reais.' });
    }
    if (c.multaTipo !== null && (c.multaValor === null || c.multaValor === 0)) {
      ctx.addIssue({ code: 'custom', path: ['multaValor'], message: 'Informe o valor da multa.' });
    }
    if (c.multaTipo === 'percentual' && c.multaValor !== null && c.multaValor > MAX_PERCENTUAL_BP) {
      ctx.addIssue({ code: 'custom', path: ['multaValor'], message: 'A multa não pode passar de 1000%.' });
    }
  });

export const salvarCondicoesSchema = z.object({
  modeloId: z.number('Escolha o modelo do contrato.').int().positive('Escolha o modelo do contrato.'),
  condicoes: condicoesContratoSchema,
});
export type SalvarCondicoesInput = z.output<typeof salvarCondicoesSchema>;

// ---------- Testemunhas ----------

export const MAX_TESTEMUNHAS = 2;

export const testemunhaSchema = z.object({
  nome: z.string('Informe o nome da testemunha.').trim().min(3, 'Informe o nome completo da testemunha.').max(120, 'O nome é longo demais.'),
  /** Opcional; quando informado, precisa ser um CPF válido. Chega com ou sem pontuação e é guardado só com dígitos. */
  cpf: z
    .string()
    .trim()
    .nullish()
    .transform((v) => (v ? somenteDigitos(v) : null))
    .refine((v) => v === null || validarCpf(v), 'CPF inválido.'),
});

export const salvarTestemunhasSchema = z.object({
  testemunhas: z.array(testemunhaSchema).max(MAX_TESTEMUNHAS, `Use no máximo ${MAX_TESTEMUNHAS} testemunhas.`),
});
export type SalvarTestemunhasInput = z.output<typeof salvarTestemunhasSchema>;

export interface TestemunhaDto {
  nome: string;
  /** Só dígitos; nulo quando não foi informado. */
  cpf: string | null;
}

// ---------- Dados do contrato (cliente, período, equipamentos) ----------

const data = z.string().refine(dataValida, 'Informe uma data válida.');

export const itemContratoSchema = z
  .object({
    produtoId: z.number().int().positive(),
    quantidade: z.number('Informe a quantidade.').int('A quantidade precisa ser inteira.').min(1, 'A quantidade precisa ser ao menos 1.').max(100_000),
    descontoCentavos: centavos.default(0),
    periodos: z.array(periodoDoItemSchema).max(PERIODOS.length),
    /** Unidades escolhidas (só produtos por unidade); precisam fechar com a quantidade para gerar o PDF. */
    unidadeIds: z.array(z.number().int().positive()).max(1000).default([]),
  })
  .superRefine((item, ctx) => {
    const usados = item.periodos.map((p) => p.periodo);
    if (new Set(usados).size !== usados.length) {
      ctx.addIssue({ code: 'custom', path: ['periodos'], message: 'Cada período só pode aparecer uma vez.' });
    }
    if (new Set(item.unidadeIds).size !== item.unidadeIds.length) {
      ctx.addIssue({ code: 'custom', path: ['unidadeIds'], message: 'Há uma unidade repetida.' });
    }
  });
export type ItemContratoInput = z.output<typeof itemContratoSchema>;

export const salvarContratoSchema = z
  .object({
    clienteId: z.number('Escolha o cliente.').int().positive('Escolha o cliente.'),
    /** Orçamento aprovado de onde o contrato nasce (opcional: o contrato pode ser direto). */
    orcamentoId: z.number().int().positive().nullish().transform((v) => v ?? null),
    inicioEm: data,
    vencimentoEm: data,
    /** Meia diária (só em locação de um dia): período escolhido dentro das 24 horas. */
    meiaDiariaDe: z.string().nullish().transform((v) => v ?? null),
    meiaDiariaAte: z.string().nullish().transform((v) => v ?? null),
    descontoCentavos: centavos.default(0),
    /** Deslocamento de entrega e retirada (só o valor; vale 0 quando não há entrega). */
    entregaCentavos: centavos.default(0),
    itens: z.array(itemContratoSchema).max(200, 'Use no máximo 200 itens.'),
  })
  .superRefine((c, ctx) => {
    if (dataValida(c.inicioEm) && dataValida(c.vencimentoEm) && diferencaEmDias(c.inicioEm, c.vencimentoEm) < 0) {
      ctx.addIssue({ code: 'custom', path: ['vencimentoEm'], message: 'A data final não pode ser antes da inicial.' });
    }
    const erroMeia = erroDaMeiaDiaria(c.inicioEm, c.vencimentoEm, c.meiaDiariaDe, c.meiaDiariaAte);
    if (erroMeia) ctx.addIssue({ code: 'custom', path: ['meiaDiariaDe'], message: erroMeia });
    const produtos = c.itens.map((i) => i.produtoId);
    if (new Set(produtos).size !== produtos.length) {
      ctx.addIssue({ code: 'custom', path: ['itens'], message: 'Cada produto aparece uma vez só; ajuste a quantidade.' });
    }
  });
export type SalvarContratoInput = z.output<typeof salvarContratoSchema>;

// ---------- Consultas ----------

export const listarContratosSchema = paginacaoSchema.extend({
  busca: z.string().trim().max(80).optional(),
  status: z.enum(STATUS_CONTRATO).optional(),
  /** Ativos com o vencimento já passado e sem encerrar. */
  vencidos: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  /** Ativos que vencem em até N dias a partir de hoje (inclui os que já venceram e seguem sem encerrar). */
  venceEmDias: z.coerce.number().int().min(0).max(365).optional(),
  /** Ativos que vencem **depois** de N dias a partir de hoje (não inclui os vencidos). Com `venceEmDias`, forma uma faixa: de N+1 a M dias. */
  venceDepoisDeDias: z.coerce.number().int().min(0).max(365).optional(),
  clienteId: z.coerce.number().int().positive().optional(),
  /** Arquivados saem da lista normal; essa opção mostra só eles. */
  arquivo: z.enum(['ativos', 'arquivados']).default('ativos'),
  ordem: z.enum(['recentes', 'numero', 'vencimento']).default('recentes'),
  direcao: z.enum(['asc', 'desc']).default('desc'),
});
export type ListarContratosParams = z.infer<typeof listarContratosSchema>;

export const unidadesLivresSchema = z.object({
  produtoId: z.coerce.number().int().positive(),
  inicio: data,
  fim: data,
  busca: z.string().trim().max(60).optional(),
  ignorarContratoId: z.coerce.number().int().positive().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(500).default(50),
});
export type UnidadesLivresParams = z.infer<typeof unidadesLivresSchema>;

// ---------- Encerrar, renovar ----------

export const DESTINOS_DEVOLUCAO = ['manutencao', 'baixa'] as const;
export type DestinoDevolucao = (typeof DESTINOS_DEVOLUCAO)[number];

/** O que volta com problema: unidades (produto por unidade) ou quantidades (produto por quantidade). O resto volta ao estoque. */
export const encerrarContratoSchema = z.object({
  itens: z
    .array(
      z.object({
        itemId: z.number().int().positive(),
        unidades: z
          .array(z.object({ unidadeId: z.number().int().positive(), destino: z.enum(DESTINOS_DEVOLUCAO) }))
          .default([]),
        manutencao: z.number().int().min(0).max(100_000).default(0),
        baixa: z.number().int().min(0).max(100_000).default(0),
      }),
    )
    .default([]),
});
export type EncerrarContratoInput = z.output<typeof encerrarContratoSchema>;

export const renovarContratoSchema = z.object({
  vencimentoEm: data,
  valorCentavos: centavos.default(0),
  observacoes: texto(500, 'O texto é longo demais.'),
});
export type RenovarContratoInput = z.output<typeof renovarContratoSchema>;

// ---------- Saída ----------

export interface UnidadeNoContratoDto {
  id: number;
  codigo: string;
  patrimonio: string | null;
  estado: EstadoUnidade;
}

export interface UnidadeLivreDto {
  id: number;
  codigo: string;
  patrimonio: string | null;
}

export interface ItemContratoDto {
  id: number;
  produtoId: number;
  /** Nome do produto (a marca vem separada em `produtoMarca`; nomeComMarca junta os dois para busca e seletores). */
  produtoNome: string;
  produtoMarca: string | null;
  produtoPrefixo: string;
  controle: Controle;
  patrimoniado: boolean;
  quantidade: number;
  descontoCentavos: number;
  periodos: PeriodoDoItem[];
  unidades: UnidadeNoContratoDto[];
  subtotalCentavos: number;
  totalCentavos: number;
}

export interface DocumentoContratoDto extends DocumentoGeradoDto {
  /** Nome do arquivo anexado (só nos PDFs assinados). */
  nomeOriginal: string | null;
}

export interface RenovacaoDto {
  id: number;
  vencimentoAnterior: string;
  vencimentoNovo: string;
  valorCentavos: number;
  observacoes: string | null;
  criadoPor: string;
  criadoEm: string;
}

export interface ContratoResumoDto {
  id: number;
  numero: string;
  status: StatusContrato;
  clienteId: number;
  clienteNome: string;
  inicioEm: string;
  vencimentoEm: string;
  totalCentavos: number;
  /** Ativo com o vencimento já passado, ainda sem encerrar (continua segurando o estoque). */
  vencido: boolean;
  /** Dias até o vencimento de um contrato ativo (negativo se já venceu); nulo nos demais. */
  diasParaVencer: number | null;
  orcamentoNumero: string | null;
  criadoEm: string;
  /** Quando foi arquivado (some da lista normal; não muda o status). */
  arquivadoEm: string | null;
}

/** Contrato só é arquivado depois de encerrado ou cancelado; ativo continua gerando aviso de vencimento. */
export const contratoPodeArquivar = (status: StatusContrato) => status === 'rascunho' || status === 'encerrado' || status === 'cancelado';

export interface ContratoDto extends ContratoResumoDto {
  /** Meia diária (locação de um dia): período dentro das 24 horas, de hora em hora. */
  meiaDiariaDe: string | null;
  meiaDiariaAte: string | null;
  cliente: ClienteResumoDto;
  orcamento: { id: number; numero: string } | null;
  modelo: { id: number; nome: string; versao: number } | null;
  /** O modelo mudou depois que o texto deste contrato foi gravado (informativo). */
  modeloAlterado: boolean;
  itens: ItemContratoDto[];
  subtotalCentavos: number;
  descontoCentavos: number;
  /** Deslocamento de entrega e retirada, somado ao total. */
  entregaCentavos: number;
  condicoes: CondicoesContrato;
  /** As condições já foram revisadas e salvas no passo a passo. */
  condicoesDefinidas: boolean;
  testemunhas: TestemunhaDto[];
  /** O passo antigo de testemunhas foi confirmado em contratos anteriores. */
  testemunhasDefinidas: boolean;
  /** O que falta para gerar o PDF (vazio = pronto). */
  pendencias: string[];
  /** Avisos que não impedem gerar o PDF (por exemplo, dados da empresa em branco). */
  avisos: string[];
  pdfs: DocumentoContratoDto[];
  assinados: DocumentoContratoDto[];
  renovacoes: RenovacaoDto[];
  geradoEm: string | null;
  ativadoEm: string | null;
  ativadoVia: 'manual' | 'pdf_assinado' | null;
  encerradoEm: string | null;
  canceladoEm: string | null;
  criadoPor: string;
  atualizadoEm: string;
}

export interface PadroesContratoDto {
  hoje: string;
  padroes: PadroesCondicoes;
}

export const ROTULO_DESTINO_DEVOLUCAO: Record<DestinoDevolucao, string> = {
  manutencao: 'Manutenção',
  baixa: 'Baixa',
};

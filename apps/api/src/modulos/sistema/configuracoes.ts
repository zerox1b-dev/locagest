import { eq } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { configuracoes } from '../../db/schema';

/** Padrões de instalação. O cliente edita em Configurações (etapa 8); até lá valem estes. */
export const PADROES_CONFIG = {
  /** Dias de validade do orçamento, contados da data em que é criado. */
  'orcamento.validade_dias': 15,
  /** Dias corridos que a aprovação do orçamento segura o estoque. */
  'reserva.dias_apos_aprovar': 7,
  /** Condições sugeridas no contrato, em pontos-base (50% = 5000). Provisórias; o cliente define as finais. */
  'contrato.multa_percentual_bp': 5000,
  'contrato.juros_mora_bp': 200,
  'contrato.caucao_percentual_bp': 3000,
} as const;

export type ChaveConfig = keyof typeof PADROES_CONFIG;

export class ConfiguracoesRepositorio {
  constructor(private readonly db: Executor) {}

  numero(chave: ChaveConfig): number {
    const linha = this.db.select().from(configuracoes).where(eq(configuracoes.chave, chave)).get();
    const valor = linha ? Number(linha.valor) : NaN;
    return Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : PADROES_CONFIG[chave];
  }

  /** Como `numero`, mas aceita 0 (por exemplo, "sem caução por padrão"). */
  numeroOuZero(chave: ChaveConfig): number {
    const linha = this.db.select().from(configuracoes).where(eq(configuracoes.chave, chave)).get();
    const valor = linha ? Number(linha.valor) : NaN;
    return Number.isFinite(valor) && valor >= 0 ? Math.floor(valor) : PADROES_CONFIG[chave];
  }
}

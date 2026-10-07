import { interpretarMarcos, MARCOS_PADRAO } from '@locagest/shared';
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

/** Chave (em texto) com os marcos de aviso de vencimento, por exemplo "30,15,7,5,3,2,1,0". */
const CHAVE_MARCOS = 'avisos.marcos_dias';

export type ChaveConfig = keyof typeof PADROES_CONFIG;

export class ConfiguracoesRepositorio {
  constructor(private readonly db: Executor) {}

  numero(chave: ChaveConfig): number {
    const linha = this.db.select().from(configuracoes).where(eq(configuracoes.chave, chave)).get();
    const valor = linha ? Number(linha.valor) : NaN;
    return Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : PADROES_CONFIG[chave];
  }

  /** Dias antes do vencimento em que o sistema avisa (0 = no dia), do maior para o menor. Valor ilegível volta ao padrão. */
  marcosDeAviso(): number[] {
    const linha = this.db.select().from(configuracoes).where(eq(configuracoes.chave, CHAVE_MARCOS)).get();
    return (linha ? interpretarMarcos(linha.valor) : null) ?? [...MARCOS_PADRAO];
  }

  /** Como `numero`, mas aceita 0 (por exemplo, "sem caução por padrão"). */
  numeroOuZero(chave: ChaveConfig): number {
    const linha = this.db.select().from(configuracoes).where(eq(configuracoes.chave, chave)).get();
    const valor = linha ? Number(linha.valor) : NaN;
    return Number.isFinite(valor) && valor >= 0 ? Math.floor(valor) : PADROES_CONFIG[chave];
  }
}

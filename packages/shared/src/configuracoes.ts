import { z } from 'zod';
import { MARCOS_PADRAO } from './avisos';
import type { Aparencia } from './aparencia';

/** Padrões do sistema que o administrador ajusta em Configurações (valores provisórios de instalação nos padrões). */
export interface PadroesDto {
  /** Dias de validade do orçamento, contados da criação. */
  validadeOrcamentoDias: number;
  /** Dias corridos que a aprovação do orçamento segura o estoque. */
  reservaDiasAposAprovar: number;
  /** Multa por atraso sugerida no contrato, em pontos-base (50% = 5000). */
  multaPercentualBp: number;
  /** Juros de mora ao mês sugeridos no contrato, em pontos-base (2% = 200). */
  jurosMoraBp: number;
  /** Caução sugerida no contrato, em pontos-base do valor do contrato (30% = 3000). */
  caucaoPercentualBp: number;
  /** Dias antes do vencimento em que o sistema avisa (0 = no dia), do maior para o menor. */
  marcosAviso: number[];
  /** Prefixo da numeração dos orçamentos (ORC-2026-0001). */
  prefixoOrcamento: string;
  /** Prefixo da numeração dos contratos (CTR-2026-0001). */
  prefixoContrato: string;
}

export const PADROES_DE_INSTALACAO: PadroesDto = {
  validadeOrcamentoDias: 15,
  reservaDiasAposAprovar: 7,
  multaPercentualBp: 5000,
  jurosMoraBp: 200,
  caucaoPercentualBp: 3000,
  marcosAviso: [...MARCOS_PADRAO],
  prefixoOrcamento: 'ORC',
  prefixoContrato: 'CTR',
};

/**
 * Assistente de configuração inicial (empresa, aparência e padrões), mostrado ao administrador no primeiro acesso de uma instalação nova.
 * `pendente` abre o assistente; `dispensada` é quando o administrador pulou (volta pelo lembrete e por Configurações); `concluida` encerra.
 * Instalações anteriores ao assistente não têm valor gravado e valem como `concluida`.
 */
export const ESTADOS_CONFIGURACAO_INICIAL = ['pendente', 'dispensada', 'concluida'] as const;
export type EstadoConfiguracaoInicial = (typeof ESTADOS_CONFIGURACAO_INICIAL)[number];

export const salvarConfiguracaoInicialSchema = z.object({
  estado: z.enum(['dispensada', 'concluida'], 'Informe se a configuração foi concluída ou dispensada.'),
});
export type SalvarConfiguracaoInicialInput = z.output<typeof salvarConfiguracaoInicialSchema>;

export interface ConfiguracoesDto {
  padroes: PadroesDto;
  aparencia: Aparencia;
  configuracaoInicial: EstadoConfiguracaoInicial;
}

const inteiro = (min: number, max: number, mensagem: string) =>
  z.number(mensagem).int(mensagem).min(min, mensagem).max(max, mensagem);

const prefixo = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9]{1,5}$/, 'Use de 2 a 6 letras ou números, começando por letra (ex.: ORC).');

export const salvarPadroesSchema = z
  .object({
    validadeOrcamentoDias: inteiro(1, 365, 'Informe de 1 a 365 dias.'),
    reservaDiasAposAprovar: inteiro(1, 90, 'Informe de 1 a 90 dias.'),
    multaPercentualBp: inteiro(0, 100_000, 'A multa vai de 0% a 1000%.'),
    jurosMoraBp: inteiro(0, 10_000, 'Os juros vão de 0% a 100% ao mês.'),
    caucaoPercentualBp: inteiro(0, 100_000, 'A caução vai de 0% a 1000% do contrato.'),
    marcosAviso: z
      .array(inteiro(0, 365, 'Cada marco vai de 0 a 365 dias.'))
      .min(1, 'Informe ao menos um marco de aviso.')
      .max(20, 'Use no máximo 20 marcos.')
      .transform((m) => [...new Set(m)].sort((a, b) => b - a)),
    prefixoOrcamento: prefixo,
    prefixoContrato: prefixo,
  })
  .superRefine((p, ctx) => {
    if (p.prefixoOrcamento === p.prefixoContrato) {
      ctx.addIssue({ code: 'custom', path: ['prefixoContrato'], message: 'O prefixo do contrato precisa ser diferente do prefixo do orçamento.' });
    }
  });
export type SalvarPadroesInput = z.output<typeof salvarPadroesSchema>;

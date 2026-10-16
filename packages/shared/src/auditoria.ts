import { z } from 'zod';
import { paginacaoSchema } from './paginacao';

/** Auditoria simples: quem criou ou alterou o quê, e quando. */
export const ENTIDADES_AUDITORIA = ['orcamento', 'contrato', 'usuario', 'modelo', 'empresa', 'configuracao'] as const;
export type EntidadeAuditoria = (typeof ENTIDADES_AUDITORIA)[number];

export const ROTULO_ENTIDADE_AUDITORIA: Record<EntidadeAuditoria, string> = {
  orcamento: 'Orçamento',
  contrato: 'Contrato',
  usuario: 'Usuário',
  modelo: 'Modelo de contrato',
  empresa: 'Dados da empresa',
  configuracao: 'Configurações',
};

export const listarAuditoriaSchema = paginacaoSchema.extend({
  entidade: z.enum(ENTIDADES_AUDITORIA).optional(),
  /** Trecho do resumo, da ação ou do nome de quem fez (sem diferenciar maiúsculas nem acentos). */
  busca: z.string().trim().max(100).optional(),
});
export type ListarAuditoriaParams = z.infer<typeof listarAuditoriaSchema>;

export interface AuditoriaDto {
  id: number;
  /** Nome de quem fez (vazio se o usuário foi removido). */
  usuario: string;
  entidade: EntidadeAuditoria;
  entidadeId: number | null;
  /** Verbo no passado: "criou", "editou", "gerou o PDF"... */
  acao: string;
  /** Frase pronta, sem dados pessoais (nunca CPF, CNPJ de cliente nem senha). */
  resumo: string;
  em: string;
}

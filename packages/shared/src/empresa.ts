import { z } from 'zod';
import { emailOpcional, telefoneOpcional, textoOpcional } from './campos';
import { normalizarDocumento, validarCnpj } from './documentos';

/** Dados da empresa do cliente: todos opcionais (a instalação vem "crua"). Aparecem no cabeçalho dos PDFs. */
export const salvarEmpresaSchema = z.object({
  razaoSocial: textoOpcional(150, 'A razão social é longa demais.'),
  cnpj: z
    .string()
    .nullish()
    .transform((v) => (v ? normalizarDocumento(v) : null))
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || validarCnpj(v), 'CNPJ inválido. Confira os dígitos.'),
  endereco: textoOpcional(300, 'O endereço é longo demais.'),
  telefone: telefoneOpcional,
  email: emailOpcional,
  rodape: textoOpcional(300, 'O rodapé é longo demais.'),
  /** Divisão do CNAE principal (dois dígitos), que o sistema pega na consulta do CNPJ: escolhe o fundo do login. */
  cnaeDivisao: z
    .string()
    .regex(/^\d{2}$/, 'Divisão do CNAE inválida.')
    .nullish()
    .transform((v) => v ?? null),
  /** Mostra o logotipo esmaecido ao fundo de todas as páginas do contrato (só se houver logotipo). */
  logotipoMarcaDagua: z.boolean().default(true),
});
export type SalvarEmpresaInput = z.output<typeof salvarEmpresaSchema>;

export interface EmpresaDto {
  razaoSocial: string | null;
  /** Só os caracteres do CNPJ, sem pontuação. */
  cnpj: string | null;
  endereco: string | null;
  /** Só os dígitos, com DDD. */
  telefone: string | null;
  email: string | null;
  rodape: string | null;
  /** Divisão do CNAE principal (dois dígitos), ou null se não veio da consulta do CNPJ. */
  cnaeDivisao: string | null;
  temLogotipo: boolean;
  logotipoMarcaDagua: boolean;
  /** A razão social já foi preenchida (sinal de que o cliente completou os dados). */
  preenchida: boolean;
  atualizadoEm: string | null;
}

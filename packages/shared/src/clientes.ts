import { z } from 'zod';
import {
  cepValido,
  normalizarDocumento,
  somenteDigitos,
  telefoneValido,
  UFS,
  validarDocumento,
  type TipoCliente,
} from './documentos';
import { paginacaoSchema } from './paginacao';

export const TIPOS_CLIENTE = ['PF', 'PJ'] as const;
export const ROTULO_TIPO_CLIENTE: Record<TipoCliente, string> = {
  PF: 'Pessoa física',
  PJ: 'Pessoa jurídica',
};
export const ROTULO_DOCUMENTO: Record<TipoCliente, string> = { PF: 'CPF', PJ: 'CNPJ' };

const texto = (max: number, mensagem: string) =>
  z
    .string()
    .trim()
    .max(max, mensagem)
    .nullish()
    .transform((v) => (v ? v : null));

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(120, 'O e-mail é longo demais.')
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Informe um e-mail válido.');

const telefone = z
  .string()
  .nullish()
  .transform((v) => (v ? somenteDigitos(v) : null))
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || telefoneValido(v), 'Informe o telefone com DDD (10 ou 11 dígitos).');

const cep = z
  .string()
  .nullish()
  .transform((v) => (v ? somenteDigitos(v) : null))
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || cepValido(v), 'O CEP precisa ter 8 dígitos.');

const uf = z
  .string()
  .trim()
  .toUpperCase()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || (UFS as readonly string[]).includes(v), 'Escolha uma UF válida.');

export const enderecoSchema = z.object({
  cep,
  logradouro: texto(150, 'O logradouro é longo demais.'),
  numero: texto(20, 'O número é longo demais.'),
  complemento: texto(120, 'O complemento é longo demais.'),
  bairro: texto(80, 'O bairro é longo demais.'),
  cidade: texto(80, 'A cidade é longa demais.'),
  uf,
});
export type EnderecoInput = z.input<typeof enderecoSchema>;
export type Endereco = z.output<typeof enderecoSchema>;

export const ENDERECO_VAZIO: Endereco = {
  cep: null,
  logradouro: null,
  numero: null,
  complemento: null,
  bairro: null,
  cidade: null,
  uf: null,
};

export const contatoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome do contato.').max(100, 'O nome é longo demais.'),
  cargo: texto(80, 'O cargo é longo demais.'),
  telefone,
  email,
});

const socioSchema = z.object({
  nome: z.string().trim().max(150),
  qualificacao: z.string().trim().max(100).nullish().transform((v) => v ?? null),
});

/** Dados da Receita Federal conferidos pela pessoa antes de salvar (só PJ). */
export const consultaCnpjSchema = z.object({
  situacaoCadastral: texto(60, 'Situação cadastral inválida.'),
  cnae: texto(200, 'CNAE inválido.'),
  naturezaJuridica: texto(120, 'Natureza jurídica inválida.'),
  porte: texto(60, 'Porte inválido.'),
  abertura: texto(10, 'Data de abertura inválida.'),
  socios: z.array(socioSchema).max(100).default([]),
});
export type ConsultaCnpjInput = z.input<typeof consultaCnpjSchema>;

const camposCliente = {
  documento: z.string().trim().min(1, 'Informe o documento.').transform(normalizarDocumento),
  nome: z.string().trim().min(2, 'Informe o nome.').max(150, 'O nome é longo demais.'),
  nomeFantasia: texto(150, 'O nome fantasia é longo demais.'),
  rg: texto(30, 'O RG é longo demais.'),
  email,
  telefone,
  endereco: enderecoSchema.nullish().transform((v) => v ?? ENDERECO_VAZIO),
  contatos: z.array(contatoSchema).max(20, 'Cadastre no máximo 20 contatos.').default([]),
  observacoes: texto(2000, 'As observações são longas demais.'),
  ativo: z.boolean().default(true),
  consultaCnpj: consultaCnpjSchema.nullish().transform((v) => v ?? null),
};

function validarDocumentoDoTipo(
  c: { tipo: TipoCliente; documento: string; rg: string | null; consultaCnpj: unknown },
  ctx: z.RefinementCtx,
) {
  if (!validarDocumento(c.tipo, c.documento)) {
    ctx.addIssue({
      code: 'custom',
      path: ['documento'],
      message: c.tipo === 'PF' ? 'CPF inválido. Confira os dígitos.' : 'CNPJ inválido. Confira os dígitos.',
    });
  }
  if (c.tipo === 'PJ' && c.rg !== null) {
    ctx.addIssue({ code: 'custom', path: ['rg'], message: 'O RG é só para pessoa física.' });
  }
}

export const criarClienteSchema = z
  .object({ tipo: z.enum(TIPOS_CLIENTE, 'Escolha pessoa física ou jurídica.'), ...camposCliente })
  .superRefine(validarDocumentoDoTipo);
export type CriarClienteInput = z.output<typeof criarClienteSchema>;

/** O tipo (PF/PJ) não muda depois do cadastro; o documento pode ser corrigido. */
export const editarClienteSchema = z.object(camposCliente);
export type EditarClienteInput = z.output<typeof editarClienteSchema>;

export const listarClientesSchema = paginacaoSchema.extend({
  busca: z.string().trim().max(80).optional(),
  tipo: z.enum(TIPOS_CLIENTE).optional(),
  situacao: z.enum(['ativos', 'inativos', 'todos']).default('ativos'),
  ordem: z.enum(['nome', 'recentes']).default('nome'),
  direcao: z.enum(['asc', 'desc']).default('asc'),
});
export type ListarClientesParams = z.infer<typeof listarClientesSchema>;

// ---------- DTOs ----------

export interface ContatoDto {
  id: number;
  nome: string;
  cargo: string | null;
  telefone: string | null;
  email: string | null;
}

export interface SocioDto {
  nome: string;
  qualificacao: string | null;
}

export interface ConsultaSalvaDto {
  situacaoCadastral: string | null;
  cnae: string | null;
  naturezaJuridica: string | null;
  porte: string | null;
  abertura: string | null;
  socios: SocioDto[];
  consultadoEm: string;
}

export interface ClienteResumoDto {
  id: number;
  tipo: TipoCliente;
  documento: string;
  nome: string;
  nomeFantasia: string | null;
  email: string | null;
  telefone: string | null;
  cidade: string | null;
  uf: string | null;
  ativo: boolean;
}

export interface ClienteDto extends ClienteResumoDto {
  rg: string | null;
  endereco: Endereco;
  contatos: ContatoDto[];
  observacoes: string | null;
  consulta: ConsultaSalvaDto | null;
  /** Com orçamento ou contrato: não pode ser excluído, só desativado. */
  vinculado: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

/** Resultado da consulta de CNPJ, já no formato do formulário. */
export interface ConsultaCnpjDto {
  documento: string;
  nome: string;
  nomeFantasia: string | null;
  email: string | null;
  telefone: string | null;
  endereco: Endereco;
  situacaoCadastral: string | null;
  cnae: string | null;
  naturezaJuridica: string | null;
  porte: string | null;
  abertura: string | null;
  socios: SocioDto[];
  /** Já existe cliente com este CNPJ. */
  clienteExistenteId: number | null;
}

/** Linha da pasta do cliente (orçamentos, contratos e anexos). */
export interface HistoricoItemDto {
  tipo: 'orcamento' | 'contrato' | 'anexo';
  titulo: string;
  descricao: string | null;
  em: string;
  /** Link para o PDF, quando houver. */
  arquivoUrl: string | null;
}

/** Endereço devolvido pela busca de CEP (cidades com CEP único podem vir sem logradouro e bairro). */
export interface EnderecoPorCepDto {
  cep: string;
  logradouro: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
}

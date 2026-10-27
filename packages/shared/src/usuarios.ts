import { z } from 'zod';
import type { Permissao } from './permissoes';

export const PERFIS = ['admin', 'usuario'] as const;
export type Perfil = (typeof PERFIS)[number];

export const SENHA_MINIMO = 8;

const senha = z
  .string()
  .min(SENHA_MINIMO, `A senha precisa ter pelo menos ${SENHA_MINIMO} caracteres.`)
  .max(128, 'A senha é longa demais.');

const login = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'O login precisa ter pelo menos 3 caracteres.')
  .max(40, 'O login é longo demais.')
  .regex(/^[a-z0-9._-]+$/, 'Use apenas letras, números, ponto, hífen e sublinhado.');

const nome = z
  .string()
  .trim()
  .min(2, 'Informe o nome.')
  .max(120, 'O nome é longo demais.');

/** E-mail de recuperação: confere só o formato; quem confirma que é de verdade é o código enviado a ele. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'O e-mail é longo demais.')
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Informe um e-mail válido.');

/** E-mail opcional do usuário (formulário): vazio vira nulo. */
const emailOpcional = z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), emailSchema.nullable()).default(null);

export const loginSchema = z.object({
  login: z.string().trim().toLowerCase().min(1, 'Informe o login.'),
  senha: z.string().min(1, 'Informe a senha.'),
  /** "Manter conectado": a sessão dura 30 dias em vez do padrão do servidor. */
  manterConectado: z.boolean().optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const trocarSenhaSchema = z.object({
  senhaAtual: z.string().min(1, 'Informe a senha atual.'),
  novaSenha: senha,
});
export type TrocarSenhaInput = z.infer<typeof trocarSenhaSchema>;

/** Perfil de acesso do usuário comum (as permissões dele). Administrador não tem: vale tudo. */
const perfilAcessoId = z.number('Escolha o perfil de acesso.').int('Escolha o perfil de acesso.').positive('Escolha o perfil de acesso.').nullish();

export const criarUsuarioSchema = z.object({
  nome,
  login,
  perfil: z.enum(PERFIS),
  perfilAcessoId,
  email: emailOpcional,
  senhaProvisoria: senha,
});
export type CriarUsuarioInput = z.infer<typeof criarUsuarioSchema>;

export const editarUsuarioSchema = z.object({
  nome,
  perfil: z.enum(PERFIS),
  perfilAcessoId,
  email: emailOpcional,
  ativo: z.boolean(),
});
export type EditarUsuarioInput = z.infer<typeof editarUsuarioSchema>;

export const redefinirSenhaSchema = z.object({
  senhaProvisoria: senha,
});
export type RedefinirSenhaInput = z.infer<typeof redefinirSenhaSchema>;

export interface UsuarioDto {
  id: number;
  nome: string;
  login: string;
  perfil: Perfil;
  /** Perfil de acesso (null para administrador). */
  perfilAcessoId: number | null;
  perfilAcesso: string | null;
  /** O que a pessoa pode fazer: todas as permissões para o administrador; as do perfil de acesso para os demais. */
  permissoes: Permissao[];
  /** E-mail de recuperação de senha (o administrador criado na instalação sempre tem). */
  email: string | null;
  ativo: boolean;
  trocarSenha: boolean;
  ultimoAcessoEm: string | null;
  criadoEm: string;
}

export interface SessaoDto {
  usuario: UsuarioDto;
}

export interface ErroApi {
  erro: string;
  campos?: Record<string, string>;
}

const codigoDeConfirmacao = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Informe o código de 6 dígitos enviado por e-mail.');

/** Pedir o código de recuperação: vai para o e-mail cadastrado do usuário. */
export const solicitarRecuperacaoSchema = z.object({ login: z.string().trim().toLowerCase().min(1, 'Informe o login.') });
export type SolicitarRecuperacaoInput = z.infer<typeof solicitarRecuperacaoSchema>;

/** Recuperar a senha de um usuário com o código recebido no e-mail dele. */
export const recuperarSenhaSchema = z.object({
  login: z.string().trim().toLowerCase().min(1, 'Informe o login.'),
  codigo: codigoDeConfirmacao,
  novaSenha: senha,
});
export type RecuperarSenhaInput = z.infer<typeof recuperarSenhaSchema>;

export const trocarEmailSchema = z.object({ email: emailSchema });
export type TrocarEmailInput = z.infer<typeof trocarEmailSchema>;

export const confirmarCodigoSchema = z.object({ codigo: codigoDeConfirmacao });
export type ConfirmarCodigoInput = z.infer<typeof confirmarCodigoSchema>;

/** Resposta de "enviamos um código": o e-mail aparece mascarado (jo***@empresa.com). */
export interface CodigoEnviadoDto {
  email: string;
  validadeMinutos: number;
}

export interface EmailRecuperacaoDto {
  /** E-mail de recuperação atual (completo), ou null se ainda não há. */
  email: string | null;
}

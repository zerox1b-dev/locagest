import { z } from 'zod';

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

export const loginSchema = z.object({
  login: z.string().trim().toLowerCase().min(1, 'Informe o login.'),
  senha: z.string().min(1, 'Informe a senha.'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const trocarSenhaSchema = z.object({
  senhaAtual: z.string().min(1, 'Informe a senha atual.'),
  novaSenha: senha,
});
export type TrocarSenhaInput = z.infer<typeof trocarSenhaSchema>;

export const criarUsuarioSchema = z.object({
  nome,
  login,
  perfil: z.enum(PERFIS),
  senhaProvisoria: senha,
});
export type CriarUsuarioInput = z.infer<typeof criarUsuarioSchema>;

export const editarUsuarioSchema = z.object({
  nome,
  perfil: z.enum(PERFIS),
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

/** Recuperar a senha do administrador com o código recebido no e-mail vinculado à licença. */
export const recuperarSenhaSchema = z.object({ codigo: codigoDeConfirmacao, novaSenha: senha });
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

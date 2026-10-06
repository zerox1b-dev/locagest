import { gerarHash, gerarSenhaProvisoria } from './modulos/auth/senha';
import type { UsuariosRepositorio } from './modulos/usuarios/repositorio';

export const LOGIN_ADMIN_PADRAO = 'admin';

/**
 * Primeira execução: cria o administrador padrão com senha provisória aleatória
 * (mostrada uma única vez) e troca obrigatória no primeiro acesso.
 * Devolve a senha, ou null se já existia algum usuário.
 */
export async function criarAdminPadrao(repo: UsuariosRepositorio): Promise<string | null> {
  if (repo.total() > 0) return null;
  const senha = gerarSenhaProvisoria();
  const agora = new Date().toISOString();
  repo.criar({
    nome: 'Administrador',
    login: LOGIN_ADMIN_PADRAO,
    senhaHash: await gerarHash(senha),
    perfil: 'admin',
    trocarSenha: true,
    criadoEm: agora,
    atualizadoEm: agora,
  });
  return senha;
}

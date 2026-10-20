import { existsSync, readFileSync, rmSync } from 'node:fs';
import { emailSchema, SENHA_MINIMO } from '@locagest/shared';
import { gerarHash, gerarSenhaProvisoria } from './modulos/auth/senha';
import type { Db } from './db/conexao';
import { ConfiguracoesRepositorio } from './modulos/sistema/configuracoes';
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

/**
 * Lê o administrador escolhido durante a instalação (desktop): arquivo de três linhas (login, senha e e-mail),
 * em UTF-8 ou UTF-16 com BOM. Devolve undefined se o arquivo não existir ou estiver inválido.
 */
export function lerAdminInformado(arquivo: string): { login: string; senha: string; email: string } | undefined {
  if (!existsSync(arquivo)) return undefined;
  const bruto = readFileSync(arquivo);
  const texto = bruto[0] === 0xff && bruto[1] === 0xfe ? bruto.toString('utf16le') : bruto.toString('utf8');
  const [login, senha, email] = texto.replace(/^﻿/, '').split(/\r?\n/);
  const loginLimpo = (login ?? '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(loginLimpo)) return undefined;
  if (!senha || senha.length < SENHA_MINIMO || senha.length > 128) return undefined;
  const emailValido = emailSchema.safeParse(email ?? '');
  if (!emailValido.success) return undefined;
  return { login: loginLimpo, senha, email: emailValido.data };
}

/**
 * Primeira execução com administrador informado na instalação: cria o usuário com a senha escolhida
 * (sem troca obrigatória) e apaga o arquivo, que não deve ficar com a senha em texto. Devolve true se criou.
 */
export async function criarAdminInformado(repo: UsuariosRepositorio, arquivo: string): Promise<boolean> {
  const informado = lerAdminInformado(arquivo);
  if (!informado && existsSync(arquivo)) {
    console.warn('admin-inicial.txt inválido (login, senha ou e-mail fora das regras): o administrador informado na instalação não foi criado.');
  }
  const jaTemUsuario = repo.total() > 0;
  if (informado && !jaTemUsuario) {
    const agora = new Date().toISOString();
    repo.criar({
      nome: 'Administrador',
      login: informado.login,
      senhaHash: await gerarHash(informado.senha),
      perfil: 'admin',
      email: informado.email,
      trocarSenha: false,
      criadoEm: agora,
      atualizadoEm: agora,
    });
  }
  // Com usuário já existente ou arquivo inválido, o arquivo também some: nunca deixar senha em texto no disco.
  if (existsSync(arquivo)) rmSync(arquivo, { force: true });
  return Boolean(informado) && !jaTemUsuario;
}

/**
 * Instalação nova (o primeiro administrador acabou de ser criado): abre o assistente de configuração inicial para ele.
 * Bancos que já existiam não passam por aqui e valem como configurados.
 */
export function marcarConfiguracaoInicialPendente(db: Db): void {
  new ConfiguracoesRepositorio(db).gravarConfiguracaoInicial('pendente', new Date().toISOString());
}

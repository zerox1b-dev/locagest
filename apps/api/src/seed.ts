import { existsSync, readFileSync, rmSync } from 'node:fs';
import { SENHA_MINIMO } from '@locagest/shared';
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

/**
 * Modo sem login (desktop): garante o administrador local que responde por todo acesso. Se o banco já tem
 * um administrador ativo (instalação anterior com login), ele é reaproveitado e o histórico continua no nome dele.
 * O usuário criado aqui tem senha aleatória que ninguém conhece: ele só existe para registrar quem fez cada coisa.
 */
export async function garantirUsuarioLocal(repo: UsuariosRepositorio): Promise<void> {
  if (repo.primeiroAdminAtivo()) return;
  const agora = new Date().toISOString();
  repo.criar({
    nome: 'Usuário local',
    login: 'local',
    senhaHash: await gerarHash(gerarSenhaProvisoria()),
    perfil: 'admin',
    trocarSenha: false,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

/**
 * Lê o administrador escolhido durante a instalação (desktop): arquivo de duas linhas, login e senha,
 * em UTF-8 ou UTF-16 com BOM. Devolve undefined se o arquivo não existir ou estiver inválido.
 */
export function lerAdminInformado(arquivo: string): { login: string; senha: string } | undefined {
  if (!existsSync(arquivo)) return undefined;
  const bruto = readFileSync(arquivo);
  const texto = bruto[0] === 0xff && bruto[1] === 0xfe ? bruto.toString('utf16le') : bruto.toString('utf8');
  const [login, senha] = texto.replace(/^﻿/, '').split(/\r?\n/);
  const loginLimpo = (login ?? '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(loginLimpo)) return undefined;
  if (!senha || senha.length < SENHA_MINIMO || senha.length > 128) return undefined;
  return { login: loginLimpo, senha };
}

/**
 * Primeira execução com administrador informado na instalação: cria o usuário com a senha escolhida
 * (sem troca obrigatória) e apaga o arquivo, que não deve ficar com a senha em texto. Devolve true se criou.
 */
export async function criarAdminInformado(repo: UsuariosRepositorio, arquivo: string): Promise<boolean> {
  const informado = lerAdminInformado(arquivo);
  const jaTemUsuario = repo.total() > 0;
  if (informado && !jaTemUsuario) {
    const agora = new Date().toISOString();
    repo.criar({
      nome: 'Administrador',
      login: informado.login,
      senhaHash: await gerarHash(informado.senha),
      perfil: 'admin',
      trocarSenha: false,
      criadoEm: agora,
      atualizadoEm: agora,
    });
  }
  // Com usuário já existente ou arquivo inválido, o arquivo também some: nunca deixar senha em texto no disco.
  if (existsSync(arquivo)) rmSync(arquivo, { force: true });
  return Boolean(informado) && !jaTemUsuario;
}

import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ArmazenamentoEmMemoria } from './armazenamento/armazenamento';
import { criarApp } from './app';
import { abrirBanco } from './db/conexao';
import { aplicarMigrations } from './db/migrar';
import { GeradorPdfFalso } from './pdf/gerador';
import { criarAdminInformado, garantirUsuarioLocal, lerAdminInformado } from './seed';

function novoApp() {
  const { db } = abrirBanco(':memory:');
  aplicarMigrations(db);
  return criarApp(db, { sessaoHoras: 1 }, { armazenamento: new ArmazenamentoEmMemoria(), gerador: new GeradorPdfFalso() });
}

function arquivo(conteudo: Buffer | string): string {
  const caminho = join(mkdtempSync(join(tmpdir(), 'lg-admin-')), 'admin-inicial.txt');
  writeFileSync(caminho, conteudo);
  return caminho;
}

describe('administrador informado na instalação', () => {
  it('cria o administrador com a senha escolhida, sem troca obrigatória, e apaga o arquivo', async () => {
    const app = novoApp();
    const caminho = arquivo('Maria.Silva\r\nsenha-forte-123');
    expect(await criarAdminInformado(app.usuariosRepo, caminho)).toBe(true);
    expect(existsSync(caminho)).toBe(false);
    const res = await app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { login: 'maria.silva', senha: 'senha-forte-123' } });
    expect(res.statusCode).toBe(200);
    expect(res.json().usuario.trocarSenha).toBe(false);
  });

  it('aceita UTF-16 com BOM (como o instalador grava) e senha com acento', () => {
    const texto = '﻿admin\r\nsenhaçã-123';
    expect(lerAdminInformado(arquivo(Buffer.from(texto, 'utf16le')))).toEqual({ login: 'admin', senha: 'senhaçã-123' });
  });

  it('recusa login ou senha fora das regras e ainda apaga o arquivo', async () => {
    const app = novoApp();
    expect(lerAdminInformado(arquivo('ab\r\nsenha-forte-123'))).toBeUndefined();
    expect(lerAdminInformado(arquivo('admin\r\ncurta'))).toBeUndefined();
    const caminho = arquivo('admin\r\ncurta');
    expect(await criarAdminInformado(app.usuariosRepo, caminho)).toBe(false);
    expect(existsSync(caminho)).toBe(false);
    expect(app.usuariosRepo.total()).toBe(0);
  });

  it('não mexe em quem já existe (reinstalação) e apaga o arquivo', async () => {
    const app = novoApp();
    await criarAdminInformado(app.usuariosRepo, arquivo('admin\r\nsenha-forte-123'));
    const caminho = arquivo('outro\r\noutra-senha-123');
    expect(await criarAdminInformado(app.usuariosRepo, caminho)).toBe(false);
    expect(existsSync(caminho)).toBe(false);
    expect(app.usuariosRepo.total()).toBe(1);
  });
});

describe('modo sem login (desktop)', () => {
  function appSemLogin() {
    const { db } = abrirBanco(':memory:');
    aplicarMigrations(db);
    return criarApp(db, { sessaoHoras: 1, semLogin: true }, { armazenamento: new ArmazenamentoEmMemoria(), gerador: new GeradorPdfFalso() });
  }

  it('cria o usuário local e responde às rotas sem cookie nem senha', async () => {
    const app = appSemLogin();
    await garantirUsuarioLocal(app.usuariosRepo);
    const me = await app.fastify.inject({ method: 'GET', url: '/api/auth/me' });
    expect(me.statusCode).toBe(200);
    expect(me.json().semLogin).toBe(true);
    expect(me.json().usuario.perfil).toBe('admin');
    const lista = await app.fastify.inject({ method: 'GET', url: '/api/produtos' });
    expect(lista.statusCode).toBe(200);
  });

  it('reaproveita o administrador que já existia e não cria outro', async () => {
    const app = appSemLogin();
    await criarAdminInformado(app.usuariosRepo, arquivo('maria\r\nsenha-forte-123'));
    await garantirUsuarioLocal(app.usuariosRepo);
    expect(app.usuariosRepo.total()).toBe(1);
    const me = await app.fastify.inject({ method: 'GET', url: '/api/auth/me' });
    expect(me.json().usuario.login).toBe('maria');
  });

  it('o modo com login continua exigindo sessão e não anuncia semLogin', async () => {
    const app = novoApp();
    await garantirUsuarioLocal(app.usuariosRepo);
    expect((await app.fastify.inject({ method: 'GET', url: '/api/auth/me' })).statusCode).toBe(401);
  });
});

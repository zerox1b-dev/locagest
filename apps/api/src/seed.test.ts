import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ArmazenamentoEmMemoria } from './armazenamento/armazenamento';
import { criarApp } from './app';
import { abrirBanco } from './db/conexao';
import { aplicarMigrations } from './db/migrar';
import { GeradorPdfFalso } from './pdf/gerador';
import { criarAdminInformado, lerAdminInformado } from './seed';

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
    const caminho = arquivo('Maria.Silva\r\nsenha-forte-123\r\nMaria@Empresa.com.br');
    expect(await criarAdminInformado(app.usuariosRepo, caminho)).toBe(true);
    expect(existsSync(caminho)).toBe(false);
    const res = await app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { login: 'maria.silva', senha: 'senha-forte-123' } });
    expect(res.statusCode).toBe(200);
    expect(res.json().usuario.trocarSenha).toBe(false);
    expect(res.json().usuario.email).toBe('maria@empresa.com.br');
  });

  it('aceita e-mails comuns, inclusive com a letra s no começo e ponto no nome', () => {
    for (const email of ['jgbispo20@gmail.com', 'sandra.souza@empresa.com.br', 'a-b_c+d@sub.dominio.org']) {
      const lido = lerAdminInformado(arquivo(`admin
senha-forte-123
${email}`));
      expect(lido?.email, email).toBe(email);
    }
  });

  it('recusa quando o e-mail falta ou é inválido (o e-mail é obrigatório)', () => {
    expect(lerAdminInformado(arquivo('admin\r\nsenha-forte-123'))).toBeUndefined();
    expect(lerAdminInformado(arquivo('admin\r\nsenha-forte-123\r\nsem-arroba'))).toBeUndefined();
    expect(lerAdminInformado(arquivo('admin\r\nsenha-forte-123\r\nfulano@semponto'))).toBeUndefined();
  });

  it('aceita UTF-16 com BOM (como o instalador grava) e senha com acento', () => {
    const texto = '﻿admin\r\nsenhaçã-123\r\nadmin@empresa.com.br';
    expect(lerAdminInformado(arquivo(Buffer.from(texto, 'utf16le')))).toEqual({ login: 'admin', senha: 'senhaçã-123', email: 'admin@empresa.com.br' });
  });

  it('recusa login ou senha fora das regras e ainda apaga o arquivo', async () => {
    const app = novoApp();
    expect(lerAdminInformado(arquivo('ab\r\nsenha-forte-123\r\na@b.com'))).toBeUndefined();
    expect(lerAdminInformado(arquivo('admin\r\ncurta\r\na@b.com'))).toBeUndefined();
    const caminho = arquivo('admin\r\ncurta\r\na@b.com');
    expect(await criarAdminInformado(app.usuariosRepo, caminho)).toBe(false);
    expect(existsSync(caminho)).toBe(false);
    expect(app.usuariosRepo.total()).toBe(0);
  });

  it('não mexe em quem já existe (reinstalação) e apaga o arquivo', async () => {
    const app = novoApp();
    await criarAdminInformado(app.usuariosRepo, arquivo('admin\r\nsenha-forte-123\r\na@b.com'));
    const caminho = arquivo('outro\r\noutra-senha-123\r\nb@c.com');
    expect(await criarAdminInformado(app.usuariosRepo, caminho)).toBe(false);
    expect(existsSync(caminho)).toBe(false);
    expect(app.usuariosRepo.total()).toBe(1);
  });
});

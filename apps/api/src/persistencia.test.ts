import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from './app';
import { ArmazenamentoEmMemoria } from './armazenamento/armazenamento';
import { GeradorPdfFalso } from './pdf/gerador';
import { carregarConfig, PASTA_DA_API } from './config';
import { abrirBanco } from './db/conexao';
import { aplicarMigrations } from './db/migrar';
import { criarAdminPadrao } from './seed';

describe('onde ficam os dados', () => {
  it('caminho relativo parte da pasta da API, não da pasta onde o comando rodou', () => {
    const cwdOriginal = process.cwd();
    try {
      process.chdir(tmpdir());
      expect(carregarConfig({}).dataDir).toBe(resolve(PASTA_DA_API, 'data'));
      expect(carregarConfig({ DATA_DIR: './outra' }).dataDir).toBe(resolve(PASTA_DA_API, 'outra'));
    } finally {
      process.chdir(cwdOriginal);
    }
  });

  it('caminho absoluto é respeitado', () => {
    const absoluto = resolve(tmpdir(), 'dados-locagest');
    expect(carregarConfig({ DATA_DIR: absoluto }).dataDir).toBe(absoluto);
  });
});

describe('reiniciar o servidor não apaga nada', () => {
  let pasta: string;
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'locagest-teste-'));
  });
  afterEach(() => rmSync(pasta, { recursive: true, force: true }));

  /** Simula um "ligar o servidor": abre o banco, aplica as migrations e garante o admin padrão. */
  async function ligar() {
    const conexao = abrirBanco(join(pasta, 'locagest.db'));
    aplicarMigrations(conexao.db);
    const app = criarApp(conexao.db, { sessaoHoras: 1 }, { armazenamento: new ArmazenamentoEmMemoria(), gerador: new GeradorPdfFalso() });
    const senhaInicial = await criarAdminPadrao(app.usuariosRepo);
    return { ...conexao, app, senhaInicial };
  }

  it('o administrador padrão só é criado na primeira vez e a senha trocada continua valendo', async () => {
    const primeira = await ligar();
    expect(primeira.senhaInicial).not.toBeNull();

    const login = await primeira.app.fastify.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { login: 'admin', senha: primeira.senhaInicial },
    });
    const cookies = { locagest_sessao: login.cookies[0]!.value };
    const troca = await primeira.app.fastify.inject({
      method: 'POST',
      url: '/api/auth/trocar-senha',
      cookies,
      payload: { senhaAtual: primeira.senhaInicial, novaSenha: 'minha-senha-nova-1' },
    });
    expect(troca.statusCode).toBe(200);
    await primeira.app.fastify.close();
    primeira.fechar();

    const segunda = await ligar();
    expect(segunda.senhaInicial).toBeNull();
    const relogin = await segunda.app.fastify.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { login: 'admin', senha: 'minha-senha-nova-1' },
    });
    expect(relogin.statusCode).toBe(200);
    expect(relogin.json().usuario.trocarSenha).toBe(false);
    await segunda.app.fastify.close();
    segunda.fechar();
  });

  it('produtos e clientes cadastrados continuam lá depois de reiniciar, várias vezes', async () => {
    const primeira = await ligar();
    const login = await primeira.app.fastify.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { login: 'admin', senha: primeira.senhaInicial },
    });
    const cookies = { locagest_sessao: login.cookies[0]!.value };
    await primeira.app.fastify.inject({
      method: 'POST',
      url: '/api/auth/trocar-senha',
      cookies,
      payload: { senhaAtual: primeira.senhaInicial, novaSenha: 'minha-senha-nova-1' },
    });
    const produto = await primeira.app.fastify.inject({
      method: 'POST',
      url: '/api/produtos',
      cookies,
      payload: { nome: 'Betoneira', prefixo: 'BET', controle: 'quantidade', quantidadeTotal: 3, precos: {} },
    });
    expect(produto.statusCode).toBe(201);
    const cliente = await primeira.app.fastify.inject({
      method: 'POST',
      url: '/api/clientes',
      cookies,
      payload: { tipo: 'PF', documento: '529.982.247-25', nome: 'Maria de Teste' },
    });
    expect(cliente.statusCode).toBe(201);
    await primeira.app.fastify.close();
    primeira.fechar();

    for (let vez = 0; vez < 3; vez++) {
      const nova = await ligar();
      const relogin = await nova.app.fastify.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { login: 'admin', senha: 'minha-senha-nova-1' },
      });
      const sessao = { locagest_sessao: relogin.cookies[0]!.value };
      const produtos = await nova.app.fastify.inject({ method: 'GET', url: '/api/produtos', cookies: sessao });
      const clientes = await nova.app.fastify.inject({ method: 'GET', url: '/api/clientes', cookies: sessao });
      expect(produtos.json().itens.map((p: { nome: string }) => p.nome)).toEqual(['Betoneira']);
      expect(clientes.json().itens.map((c: { nome: string }) => c.nome)).toEqual(['Maria de Teste']);
      await nova.app.fastify.close();
      nova.fechar();
    }
  });
});

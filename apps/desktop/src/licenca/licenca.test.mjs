import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ativar, conferirToken, desativar, gravarToken, idDaMaquina, lerInfo, lerTokenGravado } from './licenca.mjs';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const publicaB64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

function criarToken(dados, chavePrivada = privateKey) {
  const carga = Buffer.from(JSON.stringify(dados)).toString('base64url');
  return `${carga}.${sign(null, Buffer.from(carga), chavePrivada).toString('base64url')}`;
}

const pasta = mkdtempSync(join(tmpdir(), 'locagest-licenca-'));
after(() => rmSync(pasta, { recursive: true, force: true }));

describe('conferirToken', () => {
  const dados = { v: 1, lic: 'l1', maq: 'm'.repeat(64), nome: 'PC', em: '2026-10-16T00:00:00.000Z' };

  it('aceita token assinado para este computador', () => {
    assert.equal(conferirToken(criarToken(dados), dados.maq, publicaB64)?.nome, 'PC');
  });
  it('recusa token de outro computador', () => {
    assert.equal(conferirToken(criarToken(dados), 'x'.repeat(64), publicaB64), null);
  });
  it('recusa assinatura de outra chave', () => {
    const outra = generateKeyPairSync('ed25519').privateKey;
    assert.equal(conferirToken(criarToken(dados, outra), dados.maq, publicaB64), null);
  });
  it('recusa token adulterado ou lixo', () => {
    const [, assinatura] = criarToken(dados).split('.');
    const forjada = Buffer.from(JSON.stringify({ ...dados, maq: 'x'.repeat(64) })).toString('base64url');
    assert.equal(conferirToken(`${forjada}.${assinatura}`, 'x'.repeat(64), publicaB64), null);
    assert.equal(conferirToken('lixo', dados.maq, publicaB64), null);
    assert.equal(conferirToken(undefined, dados.maq, publicaB64), null);
  });
});

describe('ativar', () => {
  const resposta = (status, corpo) => async () => ({ ok: status < 400, status, json: async () => corpo });

  it('sem internet, devolve mensagem amigável', async () => {
    const r = await ativar(pasta, { chave: 'x', nome: 'PC' }, { buscar: async () => { throw new Error('rede'); } });
    assert.match(r.erro, /internet/);
  });
  it('mostra o erro do servidor', async () => {
    const r = await ativar(pasta, { chave: 'x', nome: 'PC' }, { buscar: resposta(403, { codigo: 'CHAVE_INVALIDA', erro: 'Chave inválida.' }) });
    assert.equal(r.erro, 'Chave inválida.');
  });
  it('repassa a lista de computadores quando o limite foi atingido', async () => {
    const maquinas = [{ id: '1', nome: 'A', ativadaEm: '2026-01-01' }];
    const r = await ativar(pasta, { chave: 'x', nome: 'PC' }, { buscar: resposta(409, { codigo: 'LIMITE', maximo: 5, maquinas }) });
    assert.deepEqual(r, { limite: true, maximo: 5, maquinas });
  });
  it('não grava token que não confere com a chave pública embutida', async () => {
    const maq = await idDaMaquina(pasta);
    const falso = criarToken({ v: 1, lic: 'l', maq, nome: 'PC', em: 'x' });
    const r = await ativar(pasta, { chave: 'x', nome: 'PC' }, { buscar: resposta(200, { token: falso }) });
    assert.ok(r.erro);
    assert.equal(lerTokenGravado(pasta), null);
  });
});

describe('token gravado', () => {
  it('grava e lê de volta', () => {
    gravarToken(pasta, 'abc.def');
    assert.equal(lerTokenGravado(pasta), 'abc.def');
  });
});

describe('e-mail do administrador do instalador', () => {
  it('lê a terceira linha (UTF-16 com BOM, como o instalador grava) e ignora lixo', async () => {
    const { writeFileSync } = await import('node:fs');
    const { emailDoAdminInicial } = await import('./licenca.mjs');
    const utf16 = join(pasta, 'admin-utf16.txt');
    writeFileSync(utf16, Buffer.from('﻿maria\r\nsenha-forte-123\r\nMaria@Empresa.com.br', 'utf16le'));
    assert.equal(emailDoAdminInicial(utf16), 'maria@empresa.com.br');

    const semEmail = join(pasta, 'admin-sem-email.txt');
    writeFileSync(semEmail, 'maria\r\nsenha-forte-123');
    assert.equal(emailDoAdminInicial(semEmail), undefined);
    const ruim = join(pasta, 'admin-ruim.txt');
    writeFileSync(ruim, 'maria\r\nsenha-forte-123\r\nsem-arroba');
    assert.equal(emailDoAdminInicial(ruim), undefined);
    assert.equal(emailDoAdminInicial(join(pasta, 'nao-existe.txt')), undefined);
  });

  it('a ativação envia o e-mail ao servidor', async () => {
    let corpo;
    const buscar = async (_url, init) => {
      corpo = JSON.parse(init.body);
      return { ok: false, status: 403, json: async () => ({ erro: 'x' }) };
    };
    await ativar(pasta, { chave: 'k', nome: 'PC', email: 'a@b.com' }, { buscar });
    assert.equal(corpo.email, 'a@b.com');
  });
});

describe('chave guardada, info e desativação', () => {
  // "Proteção" de mentira: reversível, só para testar o fluxo (no app é o safeStorage do Windows).
  const protecao = {
    disponivel: () => true,
    cifrar: (t) => Buffer.from(`cifrado:${t}`).toString('base64'),
    decifrar: (b) => Buffer.from(b, 'base64').toString().replace('cifrado:', ''),
  };
  const resposta = (status, corpo) => async () => ({ ok: status < 400, status, json: async () => corpo });

  it('ao ativar guarda a chave cifrada e a tela consegue lê-la de volta', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'locagest-chave-'));
    const maq = await idDaMaquina(dir);
    const token = criarToken({ v: 1, lic: 'l1', maq, nome: 'Recepção', em: '2026-10-16T12:00:00.000Z' });
    const r = await ativar(dir, { chave: 'abcd efgh-jkmn', nome: 'Recepção' }, { buscar: resposta(200, { token }), protecao, chavePublicaBase64: publicaB64 });
    assert.deepEqual(r, { ok: true });
    const info = await lerInfo(dir, protecao, publicaB64);
    assert.deepEqual(info, { ativado: true, nomeComputador: 'Recepção', ativadoEm: '2026-10-16T12:00:00.000Z', chave: 'ABCD-EFGH-JKMN' });
    // O arquivo não guarda a chave em texto puro.
    assert.ok(!readFileSync(join(dir, 'licenca.json'), 'utf8').includes('ABCD'));
    rmSync(dir, { recursive: true, force: true });
  });

  it('sem proteção disponível (ou ativado antes disso), a chave vem nula', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'locagest-chave-'));
    const maq = await idDaMaquina(dir);
    const token = criarToken({ v: 1, lic: 'l1', maq, nome: 'PC', em: 'x' });
    await ativar(dir, { chave: 'ABCD-EFGH-JKMN', nome: 'PC' }, { buscar: resposta(200, { token }), protecao: { ...protecao, disponivel: () => false }, chavePublicaBase64: publicaB64 });
    assert.equal((await lerInfo(dir, protecao, publicaB64)).chave, null);
    assert.deepEqual(await lerInfo(mkdtempSync(join(tmpdir(), 'locagest-vazio-')), protecao, publicaB64), { ativado: false });
    rmSync(dir, { recursive: true, force: true });
  });

  it('desativar só apaga a licença local se o servidor confirmar', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'locagest-desativar-'));
    gravarToken(dir, 'abc.def', 'x');
    const semRede = await desativar(dir, { buscar: async () => { throw new Error('rede'); } });
    assert.match(semRede.erro, /internet/);
    assert.equal(lerTokenGravado(dir), 'abc.def');

    const recusou = await desativar(dir, { buscar: resposta(500, { erro: 'Erro interno.' }) });
    assert.equal(recusou.erro, 'Erro interno.');
    assert.equal(lerTokenGravado(dir), 'abc.def');

    let corpoEnviado;
    const ok = await desativar(dir, { buscar: async (_u, init) => { corpoEnviado = JSON.parse(init.body); return { ok: true, status: 200, json: async () => ({ ok: true }) }; } });
    assert.deepEqual(ok, { ok: true });
    assert.equal(corpoEnviado.token, 'abc.def');
    assert.equal(lerTokenGravado(dir), null);
    // Sem nada gravado, desativar não dá erro.
    assert.deepEqual(await desativar(dir, { buscar: resposta(200, {}) }), { ok: true });
    rmSync(dir, { recursive: true, force: true });
  });
});

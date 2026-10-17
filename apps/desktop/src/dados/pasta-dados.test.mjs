import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { assumirPasta, bater, caminhoDeRede, copiarDados, inspecionarPasta, lerTrava, liberarPasta, VALIDADE_DA_TRAVA_MS } from './pasta-dados.mjs';

let raiz;
beforeEach(() => {
  raiz = mkdtempSync(join(tmpdir(), 'locagest-dados-'));
});
afterEach(() => rmSync(raiz, { recursive: true, force: true }));

test('reconhece caminho de rede', () => {
  assert.equal(caminhoDeRede('\\\\servidor\\compartilhada\\dados'), true);
  assert.equal(caminhoDeRede('//servidor/pasta'), true);
  assert.equal(caminhoDeRede('C:\\Dados'), false);
  assert.equal(caminhoDeRede(raiz), false);
});

test('inspeciona: pasta nova vazia e pasta com banco', () => {
  const nova = join(raiz, 'nova');
  const vazia = inspecionarPasta(nova);
  assert.deepEqual({ existe: vazia.existe, gravavel: vazia.gravavel, temBanco: vazia.temBanco, vazia: vazia.vazia, emRede: vazia.emRede }, { existe: true, gravavel: true, temBanco: false, vazia: true, emRede: false });
  writeFileSync(join(nova, 'locagest.db'), 'x');
  const comBanco = inspecionarPasta(nova);
  assert.equal(comBanco.temBanco, true);
  assert.equal(comBanco.vazia, false);
});

test('copia banco, log e arquivos para a pasta nova e mantém a antiga', () => {
  const de = join(raiz, 'de');
  const para = join(raiz, 'para');
  mkdirSync(join(de, 'storage', 'produtos'), { recursive: true });
  writeFileSync(join(de, 'locagest.db'), 'banco');
  writeFileSync(join(de, 'locagest.db-wal'), 'log');
  writeFileSync(join(de, 'storage', 'produtos', 'foto.png'), 'foto');
  writeFileSync(join(de, 'locagest.trava'), '{}');
  mkdirSync(join(de, 'anteriores', 'x'), { recursive: true });
  copiarDados(de, para);
  assert.equal(readFileSync(join(para, 'locagest.db'), 'utf8'), 'banco');
  assert.equal(readFileSync(join(para, 'locagest.db-wal'), 'utf8'), 'log');
  assert.equal(readFileSync(join(para, 'storage', 'produtos', 'foto.png'), 'utf8'), 'foto');
  assert.equal(existsSync(join(para, 'locagest.trava')), false);
  assert.equal(existsSync(join(para, 'anteriores')), false);
  assert.equal(existsSync(join(de, 'locagest.db')), true);
});

test('recusa copiar para pasta que já tem banco ou para dentro da atual', () => {
  const de = join(raiz, 'de');
  const para = join(raiz, 'para');
  mkdirSync(de);
  mkdirSync(para);
  writeFileSync(join(para, 'locagest.db'), 'outro');
  assert.throws(() => copiarDados(de, para), /já tem um banco/);
  assert.throws(() => copiarDados(de, join(de, 'dentro')), /dentro da atual/);
});

test('a trava impede um segundo computador e é liberada ao fechar', () => {
  const pasta = join(raiz, 'dados');
  const agora = 1_000_000;
  assert.equal(assumirPasta(pasta, { agora, computador: 'ESCRITORIO', pid: 111 }).ok, true);
  const bloqueado = assumirPasta(pasta, { agora: agora + 5_000, computador: 'CASA', pid: 222 });
  assert.equal(bloqueado.ok, false);
  assert.equal(bloqueado.computador, 'ESCRITORIO');
  liberarPasta(pasta, { computador: 'ESCRITORIO', pid: 111 });
  assert.equal(lerTrava(pasta), null);
  assert.equal(assumirPasta(pasta, { agora: agora + 6_000, computador: 'CASA', pid: 222 }).ok, true);
});

test('trava sem batida há mais de um minuto é considerada abandonada', () => {
  const pasta = join(raiz, 'dados');
  const agora = 5_000_000;
  assumirPasta(pasta, { agora, computador: 'ESCRITORIO', pid: 111 });
  assert.equal(assumirPasta(pasta, { agora: agora + VALIDADE_DA_TRAVA_MS - 1, computador: 'CASA', pid: 222 }).ok, false);
  assert.equal(assumirPasta(pasta, { agora: agora + VALIDADE_DA_TRAVA_MS + 1, computador: 'CASA', pid: 222 }).ok, true);
});

test('quem tem a trava renova a batida sem perder o início', () => {
  const pasta = join(raiz, 'dados');
  assumirPasta(pasta, { agora: 1000, computador: 'A', pid: 1 });
  assert.equal(bater(pasta, { agora: 20_000, computador: 'A', pid: 1 }), true);
  const t = lerTrava(pasta);
  assert.equal(t.desdeEm, 1000);
  assert.equal(t.batidaEm, 20_000);
});

test('mesmo computador com o processo anterior morto assume na hora', () => {
  const pasta = join(raiz, 'dados');
  assumirPasta(pasta, { agora: 1000, computador: 'MESMO', pid: 2_147_000_000 });
  assert.equal(assumirPasta(pasta, { agora: 2000, computador: 'MESMO', pid: process.pid }).ok, true);
});

import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { assinar, sha512DoArquivo } from './assinatura.mjs';
import { criarAtualizador, repositorioDaPlataforma } from './atualizador.mjs';

let pasta;
let chaves;
beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), 'locagest-atu-'));
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  chaves = {
    privada: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
    publica: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  };
});
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

/** electron-updater falso: `checkForUpdates` e `downloadUpdate` disparam os eventos que o de verdade dispararia. */
function montar({ assinaturaDe, ativo = true, aoDescobrir } = {}) {
  const instalador = join(pasta, 'LocaGest-Setup-0.1.200.exe');
  writeFileSync(instalador, 'conteudo do instalador');
  const au = Object.assign(new EventEmitter(), {
    chamadas: [],
    async checkForUpdates() {
      au.emit('update-available', { version: '0.1.200', releaseNotes: '- Novidade um' });
    },
    async downloadUpdate() {
      au.emit('download-progress', { percent: 42.4 });
      au.emit('update-downloaded', { version: '0.1.200', downloadedFile: instalador });
      await new Promise((r) => setTimeout(r, 120));
    },
    quitAndInstall(...args) {
      au.chamadas.push(args);
    },
  });
  const estados = [];
  const descartados = [];
  const atualizador = criarAtualizador({
    autoUpdater: au,
    versaoAtual: '0.1.100',
    ativo,
    chavePublicaBase64: chaves.publica,
    urlDaAssinatura: (v) => `https://exemplo/${v}/assinatura.json`,
    buscarJson: async () => (assinaturaDe ? assinaturaDe(await sha512DoArquivo(instalador)) : null),
    aoMudar: (e) => estados.push(e.estado),
    aoDescobrir,
    descartar: async (arquivo) => descartados.push(arquivo),
  });
  return { au, atualizador, estados, descartados };
}

test('avisa da versão nova, baixa, confere a assinatura e só então instala', async () => {
  const { au, atualizador, estados } = montar({ assinaturaDe: (sha) => assinar('0.1.200', sha, chaves.privada) });
  assert.equal(au.autoInstallOnAppQuit, false);

  await atualizador.verificar({ manual: true });
  assert.equal(atualizador.estado().estado, 'disponivel');
  assert.equal(atualizador.estado().versaoNova, '0.1.200');
  assert.equal(atualizador.estado().novidades, '- Novidade um');
  assert.equal(atualizador.instalar(), false, 'não instala antes de baixar');

  await atualizador.baixar();
  assert.equal(atualizador.estado().estado, 'pronta');
  assert.equal(au.autoInstallOnAppQuit, true);
  assert.deepEqual(estados.filter((e, i) => e !== estados[i - 1]), ['verificando', 'disponivel', 'baixando', 'pronta']);

  assert.equal(atualizador.instalar(), true);
  assert.deepEqual(au.chamadas, [[true, true]]);
});

test('avisa o sistema uma vez só por versão nova, mesmo procurando de novo', async () => {
  const avisos = [];
  const { atualizador } = montar({ aoDescobrir: (a) => avisos.push(a) });
  await atualizador.verificar();
  await atualizador.verificar();
  await atualizador.verificar({ manual: true });
  assert.deepEqual(avisos, [{ versao: '0.1.200', novidades: '- Novidade um' }]);
});

test('recusa e descarta o instalador sem assinatura, com assinatura de outra chave ou de outro arquivo', async () => {
  const outra = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
  const casos = [
    () => null,
    (sha) => assinar('0.1.200', sha, outra),
    () => assinar('0.1.200', 'OUTRO-HASH', chaves.privada),
    (sha) => assinar('0.1.199', sha, chaves.privada),
  ];
  for (const assinaturaDe of casos) {
    const { au, atualizador, descartados } = montar({ assinaturaDe });
    await atualizador.verificar({ manual: true });
    await atualizador.baixar();
    assert.equal(atualizador.estado().estado, 'erro');
    assert.match(atualizador.estado().erro, /recusada por segurança/);
    assert.equal(au.autoInstallOnAppQuit, false);
    assert.equal(descartados.length, 1);
    assert.equal(atualizador.instalar(), false);
    assert.deepEqual(au.chamadas, []);
  }
});

test('falha ao buscar a assinatura também não instala', async () => {
  const { atualizador, au } = montar({ assinaturaDe: () => { throw new Error('sem internet'); } });
  await atualizador.verificar({ manual: true });
  await atualizador.baixar();
  assert.equal(atualizador.estado().estado, 'erro');
  assert.equal(au.autoInstallOnAppQuit, false);
  assert.equal(atualizador.instalar(), false);
});

test('rodando do código-fonte não verifica nada', async () => {
  const { au, atualizador } = montar({ ativo: false });
  let chamou = false;
  au.checkForUpdates = async () => { chamou = true; };
  await atualizador.verificar({ manual: true });
  assert.equal(chamou, false);
  assert.equal(atualizador.estado().estado, 'indisponivel');
});

test('verificação em segundo plano que falha não mostra erro; a manual mostra', async () => {
  const { au, atualizador } = montar({});
  au.checkForUpdates = async () => {
    au.emit('error', new Error('rede'));
    throw new Error('rede');
  };
  await atualizador.verificar();
  assert.equal(atualizador.estado().estado, 'atualizado');
  assert.equal(atualizador.estado().erro, null);
  await atualizador.verificar({ manual: true });
  assert.equal(atualizador.estado().estado, 'erro');
  assert.match(atualizador.estado().erro, /servidor de atualizações/);
});

test('participar do beta liga e desliga o recebimento de pré-lançamentos', () => {
  const { au, atualizador } = montar({});
  assert.equal(au.allowPrerelease, false);
  assert.equal(atualizador.estado().beta, false);
  atualizador.definirBeta(true);
  assert.equal(au.allowPrerelease, true);
  assert.equal(atualizador.estado().beta, true);
  atualizador.definirBeta(false);
  assert.equal(au.allowPrerelease, false);
});

test('a chave pública é escolhida pela versão baixada (beta e estável têm chaves diferentes)', async () => {
  const outra = generateKeyPairSync('ed25519');
  const chaveBeta = outra.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const instalador = join(pasta, 'LocaGest-Setup-0.1.300-beta.exe');
  writeFileSync(instalador, 'instalador beta');
  const au = Object.assign(new EventEmitter(), {
    async checkForUpdates() {},
    async downloadUpdate() {
      au.emit('update-downloaded', { version: '0.1.300-beta', downloadedFile: instalador });
      await new Promise((r) => setTimeout(r, 120));
    },
    quitAndInstall() {},
  });
  const assinaturaBeta = assinar('0.1.300-beta', await sha512DoArquivo(instalador), outra.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'));
  const atualizador = criarAtualizador({
    autoUpdater: au,
    versaoAtual: '0.1.128',
    ativo: true,
    chavePublicaBase64: (versao) => (versao.endsWith('-beta') ? chaveBeta : chaves.publica),
    urlDaAssinatura: () => 'x',
    buscarJson: async () => assinaturaBeta,
    aoMudar: () => {},
    descartar: async () => {},
  });
  atualizador.definirBeta(true);
  au.emit('update-available', { version: '0.1.300-beta' });
  await atualizador.baixar();
  assert.equal(atualizador.estado().estado, 'pronta');
});

/** Atualizador com a versão instalada e a opção de beta escolhidas, sem o resto da montagem. */
function montarComVersao(versaoAtual, participar = false) {
  const au = Object.assign(new EventEmitter(), { async checkForUpdates() {}, async downloadUpdate() {}, quitAndInstall() {} });
  const atualizador = criarAtualizador({
    autoUpdater: au,
    versaoAtual,
    ativo: true,
    chavePublicaBase64: chaves.publica,
    urlDaAssinatura: () => 'x',
    buscarJson: async () => null,
    aoMudar: () => {},
    permitirPrerelease: participar,
  });
  return { au, atualizador };
}

test('quem está numa versão beta e sai do beta pode voltar para a última versão final, mesmo anterior', () => {
  const { au, atualizador } = montarComVersao('0.1.146-beta', false);
  assert.equal(au.allowDowngrade, true);
  au.emit('update-available', { version: '0.1.128' });
  assert.equal(atualizador.estado().rebaixa, true);
  assert.equal(atualizador.estado().versaoNova, '0.1.128');
});

test('participando do beta, nunca volta para versão anterior', () => {
  const { au, atualizador } = montarComVersao('0.1.146-beta', true);
  assert.equal(au.allowDowngrade, false);
  atualizador.definirBeta(false);
  assert.equal(au.allowDowngrade, true);
  atualizador.definirBeta(true);
  assert.equal(au.allowDowngrade, false);
});

test('na versão final, voltar para versão anterior nunca é permitido', () => {
  const { au, atualizador } = montarComVersao('0.1.128', false);
  assert.equal(au.allowDowngrade, false);
  atualizador.definirBeta(true);
  atualizador.definirBeta(false);
  assert.equal(au.allowDowngrade, false);
  au.emit('update-available', { version: '0.1.150' });
  assert.equal(atualizador.estado().rebaixa, false);
});

test('Windows e Linux têm repositórios de downloads diferentes', () => {
  assert.equal(repositorioDaPlataforma('win32').repo, 'locagest-releases-windows');
  assert.equal(repositorioDaPlataforma('linux').repo, 'locagest-releases-linux');
  assert.notEqual(repositorioDaPlataforma('win32').repo, repositorioDaPlataforma('linux').repo);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { baseDaVersao, proximaBeta, resolverVersao, versaoBeta } from './versao.mjs';

test('a base vem do package.json, sem sufixo', () => {
  assert.equal(baseDaVersao('1.0.0'), '1.0.0');
  assert.equal(baseDaVersao('1.2.3-beta.4'), '1.2.3');
  assert.throws(() => baseDaVersao('0.1'), /inválida/);
});

test('a próxima beta é a seguinte à maior já publicada da mesma base', () => {
  assert.equal(proximaBeta('1.0.0', []), 1);
  assert.equal(proximaBeta('1.0.0', ['v1.0.0-beta.1', 'v1.0.0-beta.2']), 3);
  assert.equal(proximaBeta('1.0.0', ['v1.0.0-beta.2', 'v1.0.0-beta.10']), 11);
});

test('betas de outras bases, estáveis e a numeração antiga não contam', () => {
  const tags = ['v0.1.147-beta', 'v0.1.128', 'v1.0.0', 'v1.1.0-beta.7', 'v1.0.0-beta.2'];
  assert.equal(proximaBeta('1.0.0', tags), 3);
  assert.equal(proximaBeta('1.1.0', tags), 8);
  assert.equal(proximaBeta('2.0.0', tags), 1);
});

test('formata a versão da beta e a final', () => {
  assert.equal(versaoBeta('1.0.0', 4), '1.0.0-beta.4');
  assert.equal(resolverVersao({ pacote: '1.0.0', canal: 'estavel', repo: 'x/y' }).versao, '1.0.0');
});

test('LOCAGEST_BETA_N força o número da beta (ensaio sem internet)', () => {
  process.env.LOCAGEST_BETA_N = '5';
  try {
    assert.deepEqual(resolverVersao({ pacote: '1.0.0', canal: 'beta', repo: 'x/y' }), { versao: '1.0.0-beta.5', consultou: true });
  } finally {
    delete process.env.LOCAGEST_BETA_N;
  }
});

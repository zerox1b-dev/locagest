import assert from 'node:assert/strict';
import test from 'node:test';
import { CHAVE_PUBLICA_ATUALIZACAO_BASE64, CHAVE_PUBLICA_ATUALIZACAO_LINUX_BASE64, CHAVE_PUBLICA_BETA_BASE64, chavePublicaDaVersao, ehVersaoBeta } from './chave-publica.mjs';

test('o canal vem da versão: sufixo -beta é beta, o resto é estável', () => {
  assert.equal(ehVersaoBeta('0.1.140-beta'), true);
  assert.equal(ehVersaoBeta('0.1.140-beta.2'), true);
  assert.equal(ehVersaoBeta('0.1.140'), false);
  assert.equal(chavePublicaDaVersao('0.1.140-beta'), CHAVE_PUBLICA_BETA_BASE64);
  assert.equal(chavePublicaDaVersao('0.1.140', 'win32'), CHAVE_PUBLICA_ATUALIZACAO_BASE64);
  assert.notEqual(CHAVE_PUBLICA_BETA_BASE64, CHAVE_PUBLICA_ATUALIZACAO_BASE64);
});

test('o Linux estável tem chave própria; a beta é a mesma nos dois sistemas', () => {
  assert.equal(chavePublicaDaVersao('1.0.0', 'linux'), CHAVE_PUBLICA_ATUALIZACAO_LINUX_BASE64);
  assert.equal(chavePublicaDaVersao('1.0.3', 'win32'), CHAVE_PUBLICA_ATUALIZACAO_BASE64);
  assert.equal(chavePublicaDaVersao('1.0.0-beta.2', 'linux'), CHAVE_PUBLICA_BETA_BASE64);
  assert.equal(chavePublicaDaVersao('1.0.0-beta.2', 'win32'), CHAVE_PUBLICA_BETA_BASE64);
  assert.notEqual(CHAVE_PUBLICA_ATUALIZACAO_LINUX_BASE64, CHAVE_PUBLICA_ATUALIZACAO_BASE64);
});

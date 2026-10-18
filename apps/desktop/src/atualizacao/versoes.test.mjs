import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ehMaisAntiga } from './versoes.mjs';

test('reconhece versão anterior, igual e posterior', () => {
  assert.equal(ehMaisAntiga('0.1.128', '0.1.146-beta'), true);
  assert.equal(ehMaisAntiga('0.1.146', '0.1.146-beta'), false);
  assert.equal(ehMaisAntiga('0.1.146-beta', '0.1.146'), true);
  assert.equal(ehMaisAntiga('0.1.150', '0.1.146-beta'), false);
  assert.equal(ehMaisAntiga('0.2.0', '0.1.999'), false);
  assert.equal(ehMaisAntiga('1.0.0', '1.0.0'), false);
});

test('betas numeradas: beta.2 vem antes de beta.10 e toda beta vem antes da final', () => {
  assert.equal(ehMaisAntiga('1.0.0-beta.2', '1.0.0-beta.10'), true);
  assert.equal(ehMaisAntiga('1.0.0-beta.10', '1.0.0-beta.2'), false);
  assert.equal(ehMaisAntiga('1.0.0-beta.3', '1.0.0'), true);
  assert.equal(ehMaisAntiga('1.0.0', '1.0.0-beta.3'), false);
  assert.equal(ehMaisAntiga('1.0.0-beta.3', '1.0.0-beta.3'), false);
});

test('a numeração antiga (0.1.N) vem antes de qualquer 1.0.0, beta ou final', () => {
  assert.equal(ehMaisAntiga('0.1.147-beta', '1.0.0-beta.1'), true);
  assert.equal(ehMaisAntiga('1.0.0-beta.1', '0.1.147-beta'), false);
  assert.equal(ehMaisAntiga('0.1.128', '1.0.0'), true);
});

test('quem sai do beta 1.0.0-beta.N volta para a final anterior 0.1.128', () => {
  assert.equal(ehMaisAntiga('0.1.128', '1.0.0-beta.4'), true);
});

test('versão ilegível nunca conta como anterior', () => {
  assert.equal(ehMaisAntiga('abc', '0.1.1'), false);
  assert.equal(ehMaisAntiga('0.1.1', ''), false);
});

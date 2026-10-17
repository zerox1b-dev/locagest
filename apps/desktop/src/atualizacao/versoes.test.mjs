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

test('versão ilegível nunca conta como anterior', () => {
  assert.equal(ehMaisAntiga('abc', '0.1.1'), false);
  assert.equal(ehMaisAntiga('0.1.1', ''), false);
});

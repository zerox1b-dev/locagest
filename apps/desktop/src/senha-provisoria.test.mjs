import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lerSenhaProvisoria } from './senha-provisoria.mjs';

describe('lerSenhaProvisoria', () => {
  it('pega a senha da linha que a API escreve', () => {
    assert.equal(lerSenhaProvisoria('   senha provisória: Ab3-xY9_kLm2'), 'Ab3-xY9_kLm2');
  });
  it('ignora outras linhas', () => {
    assert.equal(lerSenhaProvisoria('   login: admin'), undefined);
    assert.equal(lerSenhaProvisoria('Dados em: C:\\algo'), undefined);
  });
});

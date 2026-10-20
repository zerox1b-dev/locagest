import assert from 'node:assert/strict';
import { test } from 'node:test';
import { textoDaContaInicial, validarContaInicial } from './conta-inicial.mjs';

const ok = { login: ' Admin ', senha: 'senha-forte-1', email: ' Dono@Empresa.com.br ' };

test('normaliza login e e-mail e aceita uma conta válida', () => {
  assert.deepEqual(validarContaInicial(ok), { login: 'admin', senha: 'senha-forte-1', email: 'dono@empresa.com.br' });
});

test('recusa login fora das regras', () => {
  for (const login of ['ab', 'com espaço', 'a'.repeat(41), '', undefined]) {
    assert.match(validarContaInicial({ ...ok, login }).erro, /login/i);
  }
});

test('recusa senha curta ou longa demais e não corta espaços da senha', () => {
  assert.match(validarContaInicial({ ...ok, senha: '1234567' }).erro, /senha/i);
  assert.match(validarContaInicial({ ...ok, senha: 'x'.repeat(129) }).erro, /senha/i);
  assert.equal(validarContaInicial({ ...ok, senha: '  oito esp ' }).senha, '  oito esp ');
});

test('recusa e-mail inválido', () => {
  for (const email of ['', 'sem-arroba', 'a@b', 'a b@c.com']) {
    assert.match(validarContaInicial({ ...ok, email }).erro, /e-mail/i);
  }
});

test('o arquivo da conta tem login, senha e e-mail, um por linha', () => {
  assert.equal(textoDaContaInicial(validarContaInicial(ok)), 'admin\nsenha-forte-1\ndono@empresa.com.br\n');
});

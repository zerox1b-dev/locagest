import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { ARQUIVO_CONFIG_LOCAL, lerConfigLocal, salvarConfigLocal } from './config-local.mjs';

let pasta;
beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), 'locagest-cfg-'));
});
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

test('sem arquivo, config vazia', () => {
  assert.deepEqual(lerConfigLocal(pasta), {});
});

test('salva, lê e junta com o que já existia', () => {
  salvarConfigLocal(pasta, { participarDoBeta: true });
  salvarConfigLocal(pasta, { pastaDados: join(pasta, 'dados-x') });
  assert.deepEqual(lerConfigLocal(pasta), { participarDoBeta: true, pastaDados: join(pasta, 'dados-x') });
});

test('valor undefined apaga o campo', () => {
  salvarConfigLocal(pasta, { participarDoBeta: true, pastaDados: join(pasta, 'a') });
  salvarConfigLocal(pasta, { pastaDados: undefined });
  assert.deepEqual(lerConfigLocal(pasta), { participarDoBeta: true });
});

test('ignora campos inválidos e arquivo estragado', () => {
  writeFileSync(join(pasta, ARQUIVO_CONFIG_LOCAL), JSON.stringify({ participarDoBeta: 'sim', pastaDados: 'relativa/pasta', mover: { de: 1, para: 2 } }));
  assert.deepEqual(lerConfigLocal(pasta), {});
  writeFileSync(join(pasta, ARQUIVO_CONFIG_LOCAL), '{ não é json');
  assert.deepEqual(lerConfigLocal(pasta), {});
});

test('guarda a troca de pasta pendente', () => {
  const de = join(pasta, 'de');
  const para = join(pasta, 'para');
  salvarConfigLocal(pasta, { pastaDados: para, mover: { de, para } });
  assert.deepEqual(lerConfigLocal(pasta).mover, { de, para });
});

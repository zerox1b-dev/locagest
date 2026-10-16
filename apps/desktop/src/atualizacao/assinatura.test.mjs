import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { assinar, motivoDaRecusa } from './assinatura.mjs';

const par = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return {
    privada: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
    publica: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  };
};

test('aceita a versão e o instalador que foram assinados', () => {
  const k = par();
  const dados = assinar('0.1.200', 'HASH-A', k.privada);
  assert.equal(motivoDaRecusa(dados, { versao: '0.1.200', sha512: 'HASH-A', chavePublicaBase64: k.publica }), null);
});

test('recusa instalador diferente, versão diferente e chave de outra pessoa', () => {
  const k = par();
  const dados = assinar('0.1.200', 'HASH-A', k.privada);
  assert.match(motivoDaRecusa(dados, { versao: '0.1.200', sha512: 'HASH-B', chavePublicaBase64: k.publica }), /não é o que foi assinado/);
  assert.match(motivoDaRecusa(dados, { versao: '0.1.201', sha512: 'HASH-A', chavePublicaBase64: k.publica }), /outra versão/);
  assert.equal(motivoDaRecusa(dados, { versao: '0.1.200', sha512: 'HASH-A', chavePublicaBase64: par().publica }), 'assinatura inválida');
});

test('recusa assinatura adulterada, ausente ou malformada', () => {
  const k = par();
  const dados = assinar('0.1.200', 'HASH-A', k.privada);
  const esperado = { versao: '0.1.200', sha512: 'HASH-A', chavePublicaBase64: k.publica };
  assert.equal(motivoDaRecusa({ ...dados, assinatura: Buffer.alloc(64).toString('base64') }, esperado), 'assinatura inválida');
  assert.equal(motivoDaRecusa(null, esperado), 'assinatura ausente');
  assert.equal(motivoDaRecusa({ versao: '0.1.200' }, esperado), 'assinatura malformada');
});

import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { assinar, assinarVarios, motivoDaRecusa } from './assinatura.mjs';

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

test('versão com dois instaladores (AppImage e deb): cada um vale com o seu hash e nada mais', () => {
  const par = generateKeyPairSync('ed25519');
  const privada = par.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
  const publica = par.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const dados = assinarVarios('1.0.4', ['hash-appimage', 'hash-deb'], privada);
  assert.equal(dados.sha512, 'hash-appimage', 'o primeiro fica nos campos de sempre, para os apps antigos');
  assert.equal(motivoDaRecusa(dados, { versao: '1.0.4', sha512: 'hash-appimage', chavePublicaBase64: publica }), null);
  assert.equal(motivoDaRecusa(dados, { versao: '1.0.4', sha512: 'hash-deb', chavePublicaBase64: publica }), null);
  assert.match(motivoDaRecusa(dados, { versao: '1.0.4', sha512: 'outro', chavePublicaBase64: publica }), /não é o que foi assinado/);
  assert.match(motivoDaRecusa(dados, { versao: '1.0.5', sha512: 'hash-deb', chavePublicaBase64: publica }), /outra versão/);
  const adulterado = { ...dados, outros: [{ sha512: 'hash-deb', assinatura: dados.assinatura }] };
  assert.equal(motivoDaRecusa(adulterado, { versao: '1.0.4', sha512: 'hash-deb', chavePublicaBase64: publica }), 'assinatura inválida');
  assert.deepEqual(assinarVarios('1.0.4', ['um'], privada), assinar('1.0.4', 'um', privada));
});

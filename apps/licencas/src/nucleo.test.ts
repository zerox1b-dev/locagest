import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { assinarToken, emailValido, gerarChave, gerarCodigo, hashDaChave, hashDoCodigo, mascararEmail, normalizarChave, verificarToken } from './nucleo';

describe('chave de licença', () => {
  it('gera no formato XXXX-XXXX-XXXX, sem símbolos ambíguos', () => {
    for (let i = 0; i < 200; i++) {
      const chave = gerarChave();
      expect(chave).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    }
  });

  it('normaliza minúsculas, espaços e hífens; rejeita o que não é chave', () => {
    expect(normalizarChave('abcd-efgh-jkmn')).toBe('ABCDEFGHJKMN');
    expect(normalizarChave(' ABCD EFGH JKMN ')).toBe('ABCDEFGHJKMN');
    expect(normalizarChave('ABCD-EFGH-JKM')).toBeNull();
    expect(normalizarChave('ABCD-EFGH-JKM0')).toBeNull();
    expect(normalizarChave('ABCD-EFGH-JKMO')).toBeNull();
  });

  it('o hash não depende da formatação digitada', async () => {
    expect(await hashDaChave(normalizarChave('abcd-efgh-jkmn')!)).toBe(await hashDaChave('ABCDEFGHJKMN'));
  });
});

describe('token assinado', () => {
  it('é verificável com a chave pública (como o aplicativo faz) e quebra se alterado', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const privadaB64 = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
    const token = await assinarToken({ v: 1, lic: 'lic-1', maq: 'a'.repeat(64), nome: 'Recepção', em: '2026-10-16T12:00:00.000Z' }, privadaB64);

    const [carga, assinatura] = token.split('.') as [string, string];
    const publica = createPublicKey(publicKey.export({ type: 'spki', format: 'pem' }));
    expect(verify(null, Buffer.from(carga), publica, Buffer.from(assinatura, 'base64url'))).toBe(true);
    expect(JSON.parse(Buffer.from(carga, 'base64url').toString()).nome).toBe('Recepção');

    const adulterada = Buffer.from(JSON.stringify({ v: 1, lic: 'outra', maq: 'a'.repeat(64), nome: 'x', em: 'y' })).toString('base64url');
    expect(verify(null, Buffer.from(adulterada), publica, Buffer.from(assinatura, 'base64url'))).toBe(false);
  });
});

describe('verificarToken (o Worker confere os tokens que emitiu)', () => {
  it('aceita o token assinado e recusa o adulterado', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const privada = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
    const publica = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
    const token = await assinarToken({ v: 1, lic: 'l1', maq: 'a'.repeat(64), nome: 'PC', em: 'x' }, privada);
    expect((await verificarToken(token, publica))?.lic).toBe('l1');
    const [carga, assinatura] = token.split('.') as [string, string];
    const forjada = Buffer.from(JSON.stringify({ v: 1, lic: 'outra', maq: 'a'.repeat(64), nome: 'PC', em: 'x' })).toString('base64url');
    expect(await verificarToken(`${forjada}.${assinatura}`, publica)).toBeNull();
    expect(await verificarToken(`${carga}.AAAA`, publica)).toBeNull();
    expect(await verificarToken('lixo', publica)).toBeNull();
  });
});

describe('e-mail e código', () => {
  it('valida o formato do e-mail', () => {
    expect(emailValido('a@b.com')).toBe(true);
    expect(emailValido('sem-arroba')).toBe(false);
    expect(emailValido('a@semponto')).toBe(false);
    expect(emailValido('a b@c.com')).toBe(false);
  });

  it('mascara o e-mail', () => {
    expect(mascararEmail('joao.silva@empresa.com.br')).toBe('jo***@empresa.com.br');
  });

  it('gera código de 6 dígitos e o hash depende do pedido', async () => {
    for (let i = 0; i < 100; i++) expect(gerarCodigo()).toMatch(/^\d{6}$/);
    expect(await hashDoCodigo('p1', '123456')).not.toBe(await hashDoCodigo('p2', '123456'));
    expect(await hashDoCodigo('p1', '123456')).toBe(await hashDoCodigo('p1', '123456'));
  });
});

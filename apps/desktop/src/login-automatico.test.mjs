import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cookieDeSessao, entrarAutomaticamente } from './login-automatico.mjs';

const SETCOOKIE = 'locagest_sessao=abc123XYZ; Path=/; Expires=Wed, 21 Oct 2026 12:00:00 GMT; HttpOnly; SameSite=Strict';

test('extrai nome, valor e validade do cookie de sessão', () => {
  const c = cookieDeSessao(['outro=1; Path=/', SETCOOKIE]);
  assert.equal(c.name, 'locagest_sessao');
  assert.equal(c.value, 'abc123XYZ');
  assert.equal(c.expirationDate, Math.floor(Date.parse('2026-10-21T12:00:00Z') / 1000));
});

test('sem o cookie da sessão (ou vazio) devolve null', () => {
  assert.equal(cookieDeSessao([]), null);
  assert.equal(cookieDeSessao(undefined), null);
  assert.equal(cookieDeSessao(['outro=1']), null);
  assert.equal(cookieDeSessao(['locagest_sessao=; Path=/']), null);
});

test('guarda valores com sinal de igual', () => {
  assert.equal(cookieDeSessao(['locagest_sessao=a=b==; Path=/']).value, 'a=b==');
});

function respostaFalsa({ ok = true, cookies = [SETCOOKIE] } = {}) {
  return { ok, headers: { getSetCookie: () => cookies } };
}

test('entra com o login e a senha e devolve o cookie', async () => {
  let pedido;
  const busca = async (url, opcoes) => {
    pedido = { url, opcoes };
    return respostaFalsa();
  };
  const c = await entrarAutomaticamente('http://127.0.0.1:1234', { login: 'maria', senha: 'senha-forte-1' }, busca);
  assert.equal(c.value, 'abc123XYZ');
  assert.equal(pedido.url, 'http://127.0.0.1:1234/api/auth/login');
  assert.equal(pedido.opcoes.method, 'POST');
  assert.deepEqual(JSON.parse(pedido.opcoes.body), { login: 'maria', senha: 'senha-forte-1' });
});

test('falha de rede ou resposta recusada devolve null, sem lançar erro', async () => {
  assert.equal(await entrarAutomaticamente('http://x', { login: 'a', senha: 'b' }, async () => respostaFalsa({ ok: false })), null);
  assert.equal(
    await entrarAutomaticamente('http://x', { login: 'a', senha: 'b' }, async () => {
      throw new Error('sem rede');
    }),
    null,
  );
});

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ErroNegocio } from '../../erros';
import { ServidorLicencasHttp } from './servidor-licencas';

const pasta = mkdtempSync(join(tmpdir(), 'lg-licenca-'));
afterAll(() => rmSync(pasta, { recursive: true, force: true }));

function arquivoComToken(token: string): string {
  const caminho = join(pasta, `licenca-${Math.random()}.json`);
  writeFileSync(caminho, JSON.stringify({ token }));
  return caminho;
}

function resposta(status: number, corpo: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(corpo), { status })) as typeof fetch;
}

describe('ServidorLicencasHttp', () => {
  it('envia o token da instalação junto com o pedido', async () => {
    let enviado: { url: string; corpo: Record<string, unknown> } | undefined;
    const buscar = (async (url: string, init: RequestInit) => {
      enviado = { url, corpo: JSON.parse(String(init.body)) };
      return new Response(JSON.stringify({ email: 'jo***@x.com', validadeMinutos: 15 }), { status: 200 });
    }) as unknown as typeof fetch;
    const servidor = new ServidorLicencasHttp('https://licencas.exemplo', arquivoComToken('tok.en'), buscar);
    expect((await servidor.solicitarRecuperacao()).email).toBe('jo***@x.com');
    expect(enviado?.url).toBe('https://licencas.exemplo/recuperar/solicitar');
    expect(enviado?.corpo.token).toBe('tok.en');
  });

  it('lê o e-mail vinculado à licença', async () => {
    const servidor = new ServidorLicencasHttp('u', arquivoComToken('t'), resposta(200, { email: 'dono@empresa.com.br' }));
    expect(await servidor.emailAtual()).toBe('dono@empresa.com.br');
    const vazio = new ServidorLicencasHttp('u', arquivoComToken('t'), resposta(200, { email: null }));
    expect(await vazio.emailAtual()).toBeNull();
  });

  it('sem licença gravada, pede para ativar', async () => {
    const servidor = new ServidorLicencasHttp('https://licencas.exemplo', join(pasta, 'nao-existe.json'), resposta(200, {}));
    await expect(servidor.solicitarRecuperacao()).rejects.toMatchObject({ status: 403 });
  });

  it('repassa a mensagem do servidor e nunca devolve 401 (reservado ao login)', async () => {
    const arquivo = arquivoComToken('t');
    const a = new ServidorLicencasHttp('u', arquivo, resposta(403, { erro: 'Código incorreto.' }));
    await expect(a.confirmarRecuperacao('000000')).rejects.toMatchObject({ message: 'Código incorreto.', status: 403 });
    const b = new ServidorLicencasHttp('u', arquivo, resposta(401, { erro: 'x' }));
    await expect(b.confirmarRecuperacao('000000')).rejects.toMatchObject({ status: 403 });
    const c = new ServidorLicencasHttp('u', arquivo, resposta(410, { erro: 'Expirou.' }));
    await expect(c.confirmarRecuperacao('000000')).rejects.toMatchObject({ message: 'Expirou.', status: 400 });
  });

  it('sem internet, devolve mensagem amigável', async () => {
    const buscar = (async () => {
      throw new Error('rede');
    }) as unknown as typeof fetch;
    const servidor = new ServidorLicencasHttp('u', arquivoComToken('t'), buscar);
    const e = await servidor.solicitarRecuperacao().catch((x) => x);
    expect(e).toBeInstanceOf(ErroNegocio);
    expect(e.status).toBe(502);
    expect(e.message).toMatch(/internet/);
  });
});

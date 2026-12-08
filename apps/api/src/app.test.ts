import { beforeEach, describe, expect, it } from 'vitest';
import { criarApp, type App } from './app';
import { ArmazenamentoEmMemoria } from './armazenamento/armazenamento';
import { GeradorPdfFalso } from './pdf/gerador';
import { abrirBanco } from './db/conexao';
import { aplicarMigrations } from './db/migrar';
import { BLOQUEIO_MINUTOS, MAX_TENTATIVAS } from './modulos/auth/servico';
import { criarAdminPadrao } from './seed';
import { sessoes } from './db/schema';

let app: App;
let senhaAdmin: string;

beforeEach(async () => {
  const { db } = abrirBanco(':memory:');
  aplicarMigrations(db);
  app = criarApp(db, { sessaoHoras: 1 }, { armazenamento: new ArmazenamentoEmMemoria(), gerador: new GeradorPdfFalso() });
  senhaAdmin = (await criarAdminPadrao(app.usuariosRepo))!;
});

const cookieDe = (res: { cookies: { name: string; value: string }[] }): Record<string, string> => {
  const c = res.cookies.find((x) => x.name === 'locagest_sessao');
  return c ? { locagest_sessao: c.value } : {};
};

function entrar(login: string, senha: string) {
  return app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { login, senha } });
}

async function entrarComoAdmin() {
  const res = await entrar('admin', senhaAdmin);
  expect(res.statusCode).toBe(200);
  const cookies = cookieDe(res);
  // Troca obrigatória no primeiro acesso.
  const troca = await app.fastify.inject({
    method: 'POST',
    url: '/api/auth/trocar-senha',
    cookies,
    payload: { senhaAtual: senhaAdmin, novaSenha: 'nova-senha-123' },
  });
  expect(troca.statusCode).toBe(200);
  return cookies;
}

describe('login e sessão', () => {
  it('remove sessões expiradas', async () => {
    const cookies = await entrarComoAdmin();
    app.db.update(sessoes).set({ expiraEm: '2000-01-01T00:00:00.000Z' }).run();
    expect(app.sessoesRepo.limparExpiradas()).toBe(1);
    expect((await app.fastify.inject({ method: 'GET', url: '/api/auth/me', cookies })).statusCode).toBe(401);
  });

  it('cria o administrador padrão só na primeira execução', async () => {
    expect(senhaAdmin).toHaveLength(14);
    expect(await criarAdminPadrao(app.usuariosRepo)).toBeNull();
  });

  it('rejeita rotas sem login', async () => {
    const res = await app.fastify.inject({ method: 'GET', url: '/api/usuarios' });
    expect(res.statusCode).toBe(401);
  });

  it('rejeita senha errada com mensagem genérica', async () => {
    const res = await entrar('admin', 'errada');
    expect(res.statusCode).toBe(401);
    expect(res.json().erro).toBe('Login ou senha incorretos.');
    expect((await entrar('naoexiste', 'x')).json().erro).toBe('Login ou senha incorretos.');
  });

  it('"Manter conectado" faz o cookie durar 30 dias; sem marcar, vale o padrão do servidor', async () => {
    const expira = (res: Awaited<ReturnType<typeof entrar>>) =>
      new Date(res.cookies.find((c) => c.name === 'locagest_sessao')!.expires!).getTime() - Date.now();
    const comum = await entrar('admin', senhaAdmin);
    expect(expira(comum)).toBeLessThanOrEqual(3_600_000);
    const longa = await app.fastify.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { login: 'admin', senha: senhaAdmin, manterConectado: true },
    });
    const dias = expira(longa) / 86_400_000;
    expect(dias).toBeGreaterThan(29.9);
    expect(dias).toBeLessThanOrEqual(30);
  });

  it('trocar a senha encerra as outras sessões e mantém a atual', async () => {
    const outra = cookieDe(await entrar('admin', senhaAdmin));
    const atual = cookieDe(await entrar('admin', senhaAdmin));
    const troca = await app.fastify.inject({
      method: 'POST',
      url: '/api/auth/trocar-senha',
      cookies: atual,
      payload: { senhaAtual: senhaAdmin, novaSenha: 'nova-senha-123' },
    });
    expect(troca.statusCode).toBe(200);
    expect((await app.fastify.inject({ method: 'GET', url: '/api/auth/me', cookies: atual })).statusCode).toBe(200);
    expect((await app.fastify.inject({ method: 'GET', url: '/api/auth/me', cookies: outra })).statusCode).toBe(401);
  });

  it('obriga a trocar a senha provisória antes de qualquer outra coisa', async () => {
    const res = await entrar('admin', senhaAdmin);
    const cookies = cookieDe(res);
    expect(res.json().usuario.trocarSenha).toBe(true);
    const bloqueada = await app.fastify.inject({ method: 'GET', url: '/api/usuarios', cookies });
    expect(bloqueada.statusCode).toBe(403);
    const me = await app.fastify.inject({ method: 'GET', url: '/api/auth/me', cookies });
    expect(me.statusCode).toBe(200);
  });

  it('libera o sistema depois de trocar a senha e encerra a sessão no logout', async () => {
    const cookies = await entrarComoAdmin();
    const lista = await app.fastify.inject({ method: 'GET', url: '/api/usuarios', cookies });
    expect(lista.statusCode).toBe(200);
    await app.fastify.inject({ method: 'POST', url: '/api/auth/logout', cookies });
    const depois = await app.fastify.inject({ method: 'GET', url: '/api/auth/me', cookies });
    expect(depois.statusCode).toBe(401);
  });

  it('bloqueia o login após várias tentativas incorretas', async () => {
    for (let i = 0; i < MAX_TENTATIVAS; i++) await entrar('admin', 'errada');
    const res = await entrar('admin', senhaAdmin);
    expect(res.statusCode).toBe(429);
    expect(res.json().erro).toContain(`${BLOQUEIO_MINUTOS} minutos`);
  });
});

describe('usuários', () => {
  const novo = { nome: 'Maria Souza', login: 'maria', perfil: 'usuario', senhaProvisoria: 'provisoria1' };

  it('administrador cria usuário que precisa trocar a senha', async () => {
    const cookies = await entrarComoAdmin();
    const res = await app.fastify.inject({ method: 'POST', url: '/api/usuarios', cookies, payload: novo });
    expect(res.statusCode).toBe(201);
    expect(res.json()).not.toHaveProperty('senhaHash');
    const login = await entrar('maria', 'provisoria1');
    expect(login.json().usuario.trocarSenha).toBe(true);
  });

  it('valida a entrada no servidor', async () => {
    const cookies = await entrarComoAdmin();
    const res = await app.fastify.inject({
      method: 'POST',
      url: '/api/usuarios',
      cookies,
      payload: { ...novo, login: 'Maria Souza', senhaProvisoria: '123' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().campos).toHaveProperty('senhaProvisoria');
  });

  it('não repete login', async () => {
    const cookies = await entrarComoAdmin();
    await app.fastify.inject({ method: 'POST', url: '/api/usuarios', cookies, payload: novo });
    const dup = await app.fastify.inject({ method: 'POST', url: '/api/usuarios', cookies, payload: novo });
    expect(dup.statusCode).toBe(409);
  });

  it('usuário comum não gerencia usuários', async () => {
    const cookiesAdmin = await entrarComoAdmin();
    await app.fastify.inject({ method: 'POST', url: '/api/usuarios', cookies: cookiesAdmin, payload: novo });
    const res = await entrar('maria', 'provisoria1');
    const cookies = cookieDe(res);
    await app.fastify.inject({
      method: 'POST',
      url: '/api/auth/trocar-senha',
      cookies,
      payload: { senhaAtual: 'provisoria1', novaSenha: 'minha-senha-9' },
    });
    const lista = await app.fastify.inject({ method: 'GET', url: '/api/usuarios', cookies });
    expect(lista.statusCode).toBe(403);
  });

  it('mantém sempre ao menos um administrador ativo', async () => {
    const cookies = await entrarComoAdmin();
    const [admin] = (await app.fastify.inject({ method: 'GET', url: '/api/usuarios', cookies })).json();
    const res = await app.fastify.inject({
      method: 'PUT',
      url: `/api/usuarios/${admin.id}`,
      cookies,
      payload: { nome: admin.nome, perfil: 'usuario', ativo: true },
    });
    expect(res.statusCode).toBe(409);
  });

  it('desativar usuário derruba as sessões e impede o login', async () => {
    const cookiesAdmin = await entrarComoAdmin();
    const criado = (
      await app.fastify.inject({ method: 'POST', url: '/api/usuarios', cookies: cookiesAdmin, payload: novo })
    ).json();
    const cookiesMaria = cookieDe(await entrar('maria', 'provisoria1'));
    await app.fastify.inject({
      method: 'PUT',
      url: `/api/usuarios/${criado.id}`,
      cookies: cookiesAdmin,
      payload: { nome: criado.nome, perfil: 'usuario', ativo: false },
    });
    const me = await app.fastify.inject({ method: 'GET', url: '/api/auth/me', cookies: cookiesMaria });
    expect(me.statusCode).toBe(401);
    expect((await entrar('maria', 'provisoria1')).statusCode).toBe(403);
  });

  it('redefinir a senha exige nova troca no próximo acesso', async () => {
    const cookies = await entrarComoAdmin();
    const criado = (await app.fastify.inject({ method: 'POST', url: '/api/usuarios', cookies, payload: novo })).json();
    const res = await app.fastify.inject({
      method: 'POST',
      url: `/api/usuarios/${criado.id}/redefinir-senha`,
      cookies,
      payload: { senhaProvisoria: 'outraprovisoria' },
    });
    expect(res.statusCode).toBe(204);
    expect((await entrar('maria', 'provisoria1')).statusCode).toBe(401);
    expect((await entrar('maria', 'outraprovisoria')).json().usuario.trocarSenha).toBe(true);
  });
});

describe('versão do sistema', () => {
  it('informa versão e empresa sem exigir login', async () => {
    const { db } = abrirBanco(':memory:');
    aplicarMigrations(db);
    const comVersao = criarApp(db, { sessaoHoras: 1 }, { armazenamento: new ArmazenamentoEmMemoria(), gerador: new GeradorPdfFalso(), versao: '0.1.42' });
    const res = await comVersao.fastify.inject({ method: 'GET', url: '/api/versao' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ versao: '0.1.42', empresa: 'Nidus Soluções Digitais' });
  });
});

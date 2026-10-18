import { describe, expect, it } from 'vitest';
import { criarApp } from '../../app';
import { ArmazenamentoEmMemoria } from '../../armazenamento/armazenamento';
import { abrirBanco } from '../../db/conexao';
import { aplicarMigrations } from '../../db/migrar';
import { ErroNegocio } from '../../erros';
import { GeradorPdfFalso } from '../../pdf/gerador';
import { gerarHash } from '../auth/senha';
import type { ServidorLicencas } from './servidor-licencas';

/** Servidor de licenças de mentira: o código certo é 123456. */
class ServidorFalso implements ServidorLicencas {
  pedidos: string[] = [];
  email: string | null = 'dono@empresa.com.br';
  async emailAtual() {
    return this.email;
  }
  ultimoDestino: string | null = null;
  async solicitarRecuperacao(destino?: string) {
    this.pedidos.push('recuperacao');
    this.ultimoDestino = destino ?? this.email;
    return { email: 'do***@empresa.com.br', validadeMinutos: 15 };
  }
  async confirmarRecuperacao(codigo: string) {
    if (codigo !== '123456') throw new ErroNegocio('Código incorreto.', 403);
    return this.ultimoDestino;
  }
  async solicitarTrocaEmail(email: string) {
    this.pedidos.push(`troca:${email}`);
    return { email: 'no***@empresa.com.br', validadeMinutos: 15 };
  }
  async confirmarTrocaEmail(codigo: string) {
    if (codigo !== '123456') throw new ErroNegocio('Código incorreto.', 403);
    this.email = 'novo@empresa.com.br';
    return this.email;
  }
}

async function montar(servidor?: ServidorLicencas) {
  const { db } = abrirBanco(':memory:');
  aplicarMigrations(db);
  const app = criarApp(db, { sessaoHoras: 1 }, { armazenamento: new ArmazenamentoEmMemoria(), gerador: new GeradorPdfFalso(), servidorLicencas: servidor });
  const agora = new Date().toISOString();
  const base = { trocarSenha: false, criadoEm: agora, atualizadoEm: agora };
  app.usuariosRepo.criar({ ...base, nome: 'Dono', login: 'dono', perfil: 'admin', email: 'dono@empresa.com.br', senhaHash: await gerarHash('senha-antiga-1') });
  app.usuariosRepo.criar({ ...base, nome: 'Atendente', login: 'atendente', perfil: 'usuario', email: 'atendente@empresa.com.br', senhaHash: await gerarHash('senha-atendente-1') });
  app.usuariosRepo.criar({ ...base, nome: 'Sem Email', login: 'sememail', perfil: 'usuario', senhaHash: await gerarHash('senha-sememail-1') });
  const entrar = async (login: string, senha: string) => {
    const r = await app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { login, senha } });
    const c = r.cookies.find((x) => x.name === 'locagest_sessao');
    const cookies: Record<string, string> = c ? { locagest_sessao: c.value } : {};
    return { status: r.statusCode, cookies };
  };
  return { app, entrar };
}

describe('esqueci a senha do administrador', () => {
  it('sem servidor de licenças (web), fica indisponível', async () => {
    const { app } = await montar();
    const disp = await app.fastify.inject({ method: 'GET', url: '/api/auth/recuperacao' });
    expect(disp.json()).toEqual({ disponivel: false });
    const pedido = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/solicitar', payload: { login: 'dono' } });
    expect(pedido.statusCode).toBe(404);
  });

  it('funciona sem estar logado: pede o código e redefine a senha com ele', async () => {
    const servidor = new ServidorFalso();
    const { app, entrar } = await montar(servidor);
    const sessaoAntiga = await entrar('dono', 'senha-antiga-1');

    expect((await app.fastify.inject({ method: 'GET', url: '/api/auth/recuperacao' })).json()).toEqual({ disponivel: true });
    const pedido = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/solicitar', payload: { login: 'dono' } });
    expect(pedido.statusCode).toBe(200);
    expect(pedido.json().email).toBe('do***@empresa.com.br');

    const ok = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/confirmar', payload: { login: 'dono', codigo: '123456', novaSenha: 'senha-nova-123' } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().login).toBe('dono');

    expect((await entrar('dono', 'senha-antiga-1')).status).toBe(401);
    expect((await entrar('dono', 'senha-nova-123')).status).toBe(200);
    // A sessão que já existia foi encerrada.
    const me = await app.fastify.inject({ method: 'GET', url: '/api/auth/me', cookies: sessaoAntiga.cookies });
    expect(me.statusCode).toBe(401);
  });

  it('código errado não muda a senha', async () => {
    const { app, entrar } = await montar(new ServidorFalso());
    const r = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/confirmar', payload: { login: 'dono', codigo: '000000', novaSenha: 'senha-nova-123' } });
    expect(r.statusCode).toBe(403);
    expect((await entrar('dono', 'senha-antiga-1')).status).toBe(200);
  });

  it('valida o código e a senha nova no servidor', async () => {
    const { app } = await montar(new ServidorFalso());
    const a = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/confirmar', payload: { login: 'dono', codigo: 'abc', novaSenha: 'senha-nova-123' } });
    expect(a.statusCode).toBe(400);
    const b = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/confirmar', payload: { login: 'dono', codigo: '123456', novaSenha: 'curta' } });
    expect(b.statusCode).toBe(400);
  });

  it('desbloqueia o administrador que errou a senha vezes demais', async () => {
    const { app, entrar } = await montar(new ServidorFalso());
    for (let i = 0; i < 5; i++) await entrar('dono', 'errada-errada');
    expect((await entrar('dono', 'senha-antiga-1')).status).toBe(429);
    await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/solicitar', payload: { login: 'dono' } });
    await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/confirmar', payload: { login: 'dono', codigo: '123456', novaSenha: 'senha-nova-123' } });
    expect((await entrar('dono', 'senha-nova-123')).status).toBe(200);
  });
});

describe('esqueci a senha de um usuário comum', () => {
  it('o código vai para o e-mail dele e troca só a senha dele', async () => {
    const servidor = new ServidorFalso();
    const { app, entrar } = await montar(servidor);
    const p = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/solicitar', payload: { login: 'atendente' } });
    expect(p.statusCode).toBe(200);
    expect(servidor.ultimoDestino).toBe('atendente@empresa.com.br');
    const ok = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/confirmar', payload: { login: 'atendente', codigo: '123456', novaSenha: 'senha-nova-123' } });
    expect(ok.json().login).toBe('atendente');
    expect((await entrar('atendente', 'senha-nova-123')).status).toBe(200);
    expect((await entrar('dono', 'senha-antiga-1')).status).toBe(200);
  });

  it('código pedido para outro usuário não vale', async () => {
    const servidor = new ServidorFalso();
    const { app, entrar } = await montar(servidor);
    await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/solicitar', payload: { login: 'dono' } });
    const r = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/confirmar', payload: { login: 'atendente', codigo: '123456', novaSenha: 'senha-nova-123' } });
    expect(r.statusCode).toBe(403);
    expect((await entrar('atendente', 'senha-atendente-1')).status).toBe(200);
  });

  it('login inexistente, inativo ou sem e-mail recebe a mesma recusa', async () => {
    const { app } = await montar(new ServidorFalso());
    for (const login of ['nao-existe', 'sememail']) {
      const r = await app.fastify.inject({ method: 'POST', url: '/api/auth/recuperar/solicitar', payload: { login } });
      expect(r.statusCode).toBe(400);
    }
  });
});

describe('e-mail de recuperação mostrado na tela', () => {
  it('vem do servidor de licenças e corrige a cópia local do administrador', async () => {
    const servidor = new ServidorFalso();
    servidor.email = 'cadastrado-na-ativacao@empresa.com.br';
    const { app, entrar } = await montar(servidor);
    app.usuariosRepo.atualizar(app.usuariosRepo.primeiroAdminAtivo()!.id, { email: null });
    const admin = (await entrar('dono', 'senha-antiga-1')).cookies;
    const r = await app.fastify.inject({ method: 'GET', url: '/api/configuracoes/email', cookies: admin });
    expect(r.json()).toEqual({ email: 'cadastrado-na-ativacao@empresa.com.br' });
    expect(app.usuariosRepo.primeiroAdminAtivo()!.email).toBe('cadastrado-na-ativacao@empresa.com.br');
  });

  it('sem acesso ao servidor, mostra a cópia local', async () => {
    const servidor = new ServidorFalso();
    servidor.emailAtual = async () => {
      throw new ErroNegocio('sem internet', 502);
    };
    const { app, entrar } = await montar(servidor);
    const admin = (await entrar('dono', 'senha-antiga-1')).cookies;
    const r = await app.fastify.inject({ method: 'GET', url: '/api/configuracoes/email', cookies: admin });
    expect(r.json()).toEqual({ email: 'dono@empresa.com.br' });
  });
});

describe('trocar o e-mail de recuperação', () => {
  it('só o administrador vê e troca; a troca só vale com o código', async () => {
    const servidor = new ServidorFalso();
    const { app, entrar } = await montar(servidor);
    const admin = (await entrar('dono', 'senha-antiga-1')).cookies;
    const comum = (await entrar('atendente', 'senha-atendente-1')).cookies;

    expect((await app.fastify.inject({ method: 'GET', url: '/api/configuracoes/email', cookies: comum })).statusCode).toBe(403);
    expect((await app.fastify.inject({ method: 'POST', url: '/api/configuracoes/email/solicitar', cookies: comum, payload: { email: 'x@y.com' } })).statusCode).toBe(403);
    expect((await app.fastify.inject({ method: 'GET', url: '/api/configuracoes/email' })).statusCode).toBe(401);

    expect((await app.fastify.inject({ method: 'GET', url: '/api/configuracoes/email', cookies: admin })).json()).toEqual({ email: 'dono@empresa.com.br' });

    const invalido = await app.fastify.inject({ method: 'POST', url: '/api/configuracoes/email/solicitar', cookies: admin, payload: { email: 'sem-arroba' } });
    expect(invalido.statusCode).toBe(400);

    const pedido = await app.fastify.inject({ method: 'POST', url: '/api/configuracoes/email/solicitar', cookies: admin, payload: { email: 'Novo@Empresa.com.br' } });
    expect(pedido.statusCode).toBe(200);
    expect(servidor.pedidos).toContain('troca:novo@empresa.com.br');
    // Ainda não confirmou: o e-mail continua o antigo.
    expect((await app.fastify.inject({ method: 'GET', url: '/api/configuracoes/email', cookies: admin })).json().email).toBe('dono@empresa.com.br');

    const errado = await app.fastify.inject({ method: 'POST', url: '/api/configuracoes/email/confirmar', cookies: admin, payload: { login: 'dono', codigo: '000000' } });
    expect(errado.statusCode).toBe(403);

    const ok = await app.fastify.inject({ method: 'POST', url: '/api/configuracoes/email/confirmar', cookies: admin, payload: { login: 'dono', codigo: '123456' } });
    expect(ok.json()).toEqual({ email: 'novo@empresa.com.br' });
    expect((await app.fastify.inject({ method: 'GET', url: '/api/configuracoes/email', cookies: admin })).json().email).toBe('novo@empresa.com.br');
  });
});

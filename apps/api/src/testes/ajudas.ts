import { criarApp, type App } from '../app';
import { abrirBanco } from '../db/conexao';
import { aplicarMigrations } from '../db/migrar';
import { gerarHash } from '../modulos/auth/senha';
import type { Vinculos } from '../modulos/produtos/servico';

export type Cookies = Record<string, string>;

export interface Ambiente {
  app: App;
  /** Sessão de um administrador já pronto para uso (sem troca de senha pendente). */
  cookies: Cookies;
  get<T = any>(url: string): Promise<{ status: number; corpo: T }>;
  enviar<T = any>(metodo: 'POST' | 'PUT' | 'DELETE', url: string, corpo?: unknown): Promise<{ status: number; corpo: T }>;
}

/** App com banco em memória e um administrador logado. */
export async function criarAmbiente(vinculos?: Vinculos): Promise<Ambiente> {
  const { db } = abrirBanco(':memory:');
  aplicarMigrations(db);
  const app = criarApp(db, { sessaoHoras: 1 }, { vinculos });

  const agora = new Date().toISOString();
  app.usuariosRepo.criar({
    nome: 'Admin de Teste',
    login: 'admin',
    senhaHash: await gerarHash('senha-de-teste-1'),
    perfil: 'admin',
    trocarSenha: false,
    criadoEm: agora,
    atualizadoEm: agora,
  });
  const login = await app.fastify.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { login: 'admin', senha: 'senha-de-teste-1' },
  });
  const cookies: Cookies = { locagest_sessao: login.cookies[0]!.value };

  const resposta = async (res: { statusCode: number; body: string }) => ({
    status: res.statusCode,
    corpo: res.body ? JSON.parse(res.body) : undefined,
  });

  return {
    app,
    cookies,
    get: async (url) => resposta(await app.fastify.inject({ method: 'GET', url, cookies })),
    enviar: async (metodo, url, corpo) =>
      resposta(await app.fastify.inject({ method: metodo, url, cookies, payload: corpo as object | undefined })),
  };
}

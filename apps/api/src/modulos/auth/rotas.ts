import { loginSchema, trocarSenhaSchema, type SessaoDto } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { validar } from '../../validacao';
import { paraDto } from '../usuarios/servico';
import type { AuthServico } from './servico';
import type { SessoesRepositorio } from './sessoes';

export const COOKIE_SESSAO = 'locagest_sessao';

interface Deps {
  auth: AuthServico;
  sessoes: SessoesRepositorio;
  semLogin: boolean;
}

export function rotasAuth(app: FastifyInstance, { auth, sessoes, semLogin }: Deps): void {
  app.post('/api/auth/login', async (req, reply) => {
    const entrada = validar(loginSchema, req.body);
    const { usuario, token, expiraEm } = await auth.entrar(entrada);
    reply.setCookie(COOKIE_SESSAO, token, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
      expires: expiraEm,
    });
    const corpo: SessaoDto = { usuario };
    return corpo;
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies[COOKIE_SESSAO];
    if (token) sessoes.encerrar(token);
    reply.clearCookie(COOKIE_SESSAO, { path: '/' });
    return reply.code(204).send();
  });

  app.get('/api/auth/me', async (req) => {
    const corpo: SessaoDto = { usuario: paraDto(req.usuario!), ...(semLogin && { semLogin }) };
    return corpo;
  });

  app.post('/api/auth/trocar-senha', async (req) => {
    const entrada = validar(trocarSenhaSchema, req.body);
    const usuario = await auth.trocarSenha(req.usuario!.id, entrada);
    const corpo: SessaoDto = { usuario };
    return corpo;
  });
}

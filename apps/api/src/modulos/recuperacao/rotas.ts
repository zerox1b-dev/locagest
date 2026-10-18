import { confirmarCodigoSchema, recuperarSenhaSchema, solicitarRecuperacaoSchema, trocarEmailSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { validar } from '../../validacao';
import type { RecuperacaoServico } from './servico';

/**
 * Públicas (a pessoa esqueceu a senha, então não está logada): ver se há recuperação, pedir o código e
 * definir a senha nova. Administrador logado: ver o e-mail de recuperação e trocá-lo (com confirmação por código).
 * As rotas de /api/configuracoes já são só do administrador (hook do módulo de configurações).
 */
export function rotasRecuperacao(app: FastifyInstance, servico: RecuperacaoServico): void {
  app.get('/api/auth/recuperacao', async () => ({ disponivel: servico.disponivel }));

  app.post('/api/auth/recuperar/solicitar', async (req) => servico.solicitar(validar(solicitarRecuperacaoSchema, req.body)));

  app.post('/api/auth/recuperar/confirmar', async (req) => {
    const entrada = validar(recuperarSenhaSchema, req.body);
    return servico.recuperar(entrada);
  });

  app.get('/api/configuracoes/email', async () => servico.emailAtual());

  app.post('/api/configuracoes/email/solicitar', async (req) => {
    const entrada = validar(trocarEmailSchema, req.body);
    return servico.solicitarTroca(entrada);
  });

  app.post('/api/configuracoes/email/confirmar', async (req) => {
    const entrada = validar(confirmarCodigoSchema, req.body);
    return servico.confirmarTroca(entrada);
  });
}

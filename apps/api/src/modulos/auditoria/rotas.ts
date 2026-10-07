import { listarAuditoriaSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { semPermissao } from '../../erros';
import { validar } from '../../validacao';
import type { AuditoriaServico } from './servico';

export function rotasAuditoria(app: FastifyInstance, servico: AuditoriaServico): void {
  // Só o administrador consulta a auditoria.
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/auditoria') && req.usuario?.perfil !== 'admin') throw semPermissao();
  });

  app.get('/api/auditoria', async (req) => servico.listar(validar(listarAuditoriaSchema, req.query)));
}

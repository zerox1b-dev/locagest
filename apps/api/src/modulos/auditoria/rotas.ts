import { listarAuditoriaSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { semPermissao } from '../../erros';
import { podeFazer } from '../auth/permissoes';
import { validar } from '../../validacao';
import type { AuditoriaServico } from './servico';

export function rotasAuditoria(app: FastifyInstance, servico: AuditoriaServico): void {
  // Administrador, ou perfil com a permissão de ver a auditoria.
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/auditoria') && !podeFazer(req, 'admin.auditoria')) throw semPermissao();
  });

  app.get('/api/auditoria', async (req) => servico.listar(validar(listarAuditoriaSchema, req.query)));
}

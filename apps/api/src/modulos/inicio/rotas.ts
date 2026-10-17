import { layoutInicioSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { semPermissao } from '../../erros';
import { validar } from '../../validacao';
import type { InicioServico } from './servico';

export function rotasInicio(app: FastifyInstance, servico: InicioServico): void {
  app.get('/api/inicio/resumo', async (_req, reply) => reply.header('cache-control', 'no-cache').send(servico.resumo()));

  // Arranjo dos blocos: cada pessoa monta o seu; o administrador define o padrão dos demais.
  app.get('/api/inicio/layout', async (req) => servico.obterLayout(req.usuario!.id));
  app.put('/api/inicio/layout', async (req) => servico.salvarLayout(req.usuario!.id, validar(layoutInicioSchema, req.body)));
  app.delete('/api/inicio/layout', async (req) => servico.restaurarLayout(req.usuario!.id));

  app.put('/api/inicio/layout-padrao', async (req) => {
    if (req.usuario?.perfil !== 'admin') throw semPermissao();
    return servico.salvarPadrao(req.usuario.id, validar(layoutInicioSchema, req.body));
  });
  app.delete('/api/inicio/layout-padrao', async (req) => {
    if (req.usuario?.perfil !== 'admin') throw semPermissao();
    return servico.restaurarPadrao(req.usuario.id);
  });
}

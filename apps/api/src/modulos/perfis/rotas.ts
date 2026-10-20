import { salvarPerfilAcessoSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { validar } from '../../validacao';
import { exigir, soAdministrador } from '../auth/permissoes';
import type { PerfisServico } from './servico';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

/** Perfis de acesso: só o administrador cria, edita e exclui (um perfil nunca libera isso a ninguém). Quem gerencia usuários só precisa listar. */
export function rotasPerfis(app: FastifyInstance, servico: PerfisServico): void {
  app.get('/api/perfis', { preHandler: exigir('admin.usuarios') }, async () => servico.listar());

  app.post('/api/perfis', { preHandler: soAdministrador }, async (req, reply) => reply.code(201).send(servico.criar(validar(salvarPerfilAcessoSchema, req.body))));

  app.put('/api/perfis/:id', { preHandler: soAdministrador }, async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.editar(id, validar(salvarPerfilAcessoSchema, req.body));
  });

  app.delete('/api/perfis/:id', { preHandler: soAdministrador }, async (req, reply) => {
    const { id } = validar(idSchema, req.params);
    servico.excluir(id);
    return reply.code(204).send();
  });

  app.post('/api/perfis/:id/padrao', { preHandler: soAdministrador }, async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.definirPadrao(id);
  });
}

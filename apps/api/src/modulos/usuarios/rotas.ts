import { criarUsuarioSchema, editarUsuarioSchema, redefinirSenhaSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { semPermissao } from '../../erros';
import { validar } from '../../validacao';
import type { UsuariosServico } from './servico';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

export function rotasUsuarios(app: FastifyInstance, servico: UsuariosServico): void {
  // Só o administrador gerencia usuários.
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/usuarios') && req.usuario?.perfil !== 'admin') throw semPermissao();
  });

  app.get('/api/usuarios', async () => servico.listar());

  app.post('/api/usuarios', async (req, reply) => {
    const entrada = validar(criarUsuarioSchema, req.body);
    return reply.code(201).send(await servico.criar(entrada));
  });

  app.put('/api/usuarios/:id', async (req) => {
    const { id } = validar(idSchema, req.params);
    const entrada = validar(editarUsuarioSchema, req.body);
    return servico.editar(id, entrada, req.usuario!.id);
  });

  app.post('/api/usuarios/:id/redefinir-senha', async (req, reply) => {
    const { id } = validar(idSchema, req.params);
    const entrada = validar(redefinirSenhaSchema, req.body);
    await servico.redefinirSenha(id, entrada);
    return reply.code(204).send();
  });
}

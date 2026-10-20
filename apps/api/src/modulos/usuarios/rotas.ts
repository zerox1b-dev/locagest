import { criarUsuarioSchema, editarUsuarioSchema, redefinirSenhaSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { semPermissao } from '../../erros';
import { podeFazer } from '../auth/permissoes';
import { validar } from '../../validacao';
import type { UsuariosServico } from './servico';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

export function rotasUsuarios(app: FastifyInstance, servico: UsuariosServico): void {
  // Administrador, ou quem tem a permissão "gerenciar usuários" (e aí só mexe em usuários comuns: ver o serviço).
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/usuarios') && !podeFazer(req, 'admin.usuarios')) throw semPermissao();
  });

  app.get('/api/usuarios', async () => servico.listar());

  app.post('/api/usuarios', async (req, reply) => {
    const entrada = validar(criarUsuarioSchema, req.body);
    return reply.code(201).send(await servico.criar(entrada, req.usuario));
  });

  app.put('/api/usuarios/:id', async (req) => {
    const { id } = validar(idSchema, req.params);
    const entrada = validar(editarUsuarioSchema, req.body);
    return servico.editar(id, entrada, req.usuario!.id, req.usuario);
  });

  app.post('/api/usuarios/:id/redefinir-senha', async (req, reply) => {
    const { id } = validar(idSchema, req.params);
    const entrada = validar(redefinirSenhaSchema, req.body);
    await servico.redefinirSenha(id, entrada, req.usuario);
    return reply.code(204).send();
  });
}

import { listarAvisosSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { validar } from '../../validacao';
import type { AvisosServico } from './servico';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

export function rotasAvisos(app: FastifyInstance, servico: AvisosServico): void {
  app.get('/api/avisos', async (req) => servico.listar(validar(listarAvisosSchema, req.query).limite));
  // Leve, para o sino consultar de tempos em tempos.
  app.get('/api/avisos/contagem', async () => ({ naoLidos: servico.contarNaoLidos() }));

  app.post('/api/avisos/lidos', async (req) => ({ marcados: servico.marcarTodosLidos(req.usuario!.id) }));
  app.post('/api/avisos/:id/lido', async (req, reply) => {
    servico.marcarLido(validar(idSchema, req.params).id, req.usuario!.id);
    return reply.code(204).send();
  });
}

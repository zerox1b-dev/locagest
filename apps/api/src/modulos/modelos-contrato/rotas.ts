import { listarModelosSchema, previaModeloSchema, salvarModeloSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { validar } from '../../validacao';
import type { ModelosContratoServico } from './servico';
import { exigir } from '../auth/permissoes';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

export function rotasModelosContrato(app: FastifyInstance, servico: ModelosContratoServico): void {
  app.get('/api/modelos-contrato', async (req) => servico.listar(validar(listarModelosSchema, req.query)));

  app.post('/api/modelos-contrato/previa', async (req) =>
    servico.previa(validar(previaModeloSchema, req.body).corpo),
  );

  app.post('/api/modelos-contrato/previa-pdf', async (req, reply) => {
    const pdf = await servico.previaPdf(validar(previaModeloSchema, req.body).corpo);
    return reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', 'inline; filename="previa-modelo-contrato.pdf"')
      .header('cache-control', 'private, no-store')
      .send(pdf);
  });

  app.get('/api/modelos-contrato/:id', async (req) => servico.obter(validar(idSchema, req.params).id));

  app.post('/api/modelos-contrato', { preHandler: exigir('modelos_contrato.editar') }, async (req, reply) =>
    reply.code(201).send(servico.criar(validar(salvarModeloSchema, req.body), req.usuario!.id)),
  );

  app.put('/api/modelos-contrato/:id', { preHandler: exigir('modelos_contrato.editar') }, async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.editar(id, validar(salvarModeloSchema, req.body));
  });

  app.post('/api/modelos-contrato/:id/duplicar', { preHandler: exigir('modelos_contrato.editar') }, async (req, reply) =>
    reply.code(201).send(servico.duplicar(validar(idSchema, req.params).id, req.usuario!.id)),
  );

  app.delete('/api/modelos-contrato/:id', { preHandler: exigir('modelos_contrato.excluir') }, async (req, reply) => {
    servico.excluir(validar(idSchema, req.params).id);
    return reply.code(204).send();
  });
}

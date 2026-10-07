import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { validar } from '../../validacao';
import type { DocumentosServico } from './servico';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

export function rotasDocumentos(app: FastifyInstance, servico: DocumentosServico): void {
  app.get('/api/documentos/:id/arquivo', async (req, reply) => {
    const arquivo = await servico.arquivo(validar(idSchema, req.params).id);
    return reply
      .header('content-type', arquivo.tipo)
      .header('content-disposition', `inline; filename="${arquivo.nome}"`)
      .header('cache-control', 'private, no-store')
      .send(arquivo.conteudo);
  });
}

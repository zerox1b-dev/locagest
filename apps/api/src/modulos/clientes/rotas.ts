import { criarClienteSchema, editarClienteSchema, listarClientesSchema, paginacaoSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { validar } from '../../validacao';
import type { ClientesServico } from './servico';

const idSchema = z.object({ id: z.coerce.number().int().positive() });
const documentoSchema = z.object({ documento: z.string().trim().min(1).max(30) });

// O documento vai no caminho (ou no corpo), nunca em query string, para não aparecer em logs de acesso.
export function rotasClientes(app: FastifyInstance, servico: ClientesServico): void {
  app.get('/api/clientes', async (req) => servico.listar(validar(listarClientesSchema, req.query)));

  app.get('/api/clientes/documento/:documento', async (req) =>
    servico.porDocumento(validar(documentoSchema, req.params).documento),
  );

  app.get('/api/clientes/consulta-cnpj/:documento', async (req) =>
    servico.consultarCnpj(validar(documentoSchema, req.params).documento),
  );

  app.get('/api/clientes/:id', async (req) => servico.obter(validar(idSchema, req.params).id));

  app.post('/api/clientes', async (req, reply) =>
    reply.code(201).send(servico.criar(validar(criarClienteSchema, req.body))),
  );

  app.put('/api/clientes/:id', async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.editar(id, validar(editarClienteSchema, req.body));
  });

  app.delete('/api/clientes/:id', async (req, reply) => {
    servico.excluir(validar(idSchema, req.params).id);
    return reply.code(204).send();
  });

  app.get('/api/clientes/:id/historico', async (req) => {
    const { id } = validar(idSchema, req.params);
    const { pagina, porPagina } = validar(paginacaoSchema, req.query);
    return servico.historicoDoCliente(id, pagina, porPagina);
  });
}

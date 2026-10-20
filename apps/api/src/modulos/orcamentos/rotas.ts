import { consultaDisponibilidadeSchema, listarOrcamentosSchema, salvarOrcamentoSchema } from '@locagest/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { validar } from '../../validacao';
import type { OrcamentosServico } from './servico';
import { exigir } from '../auth/permissoes';

const idSchema = z.object({ id: z.coerce.number().int().positive() });
const disponibilidadeEmLoteSchema = z.object({
  inicio: z.string(),
  fim: z.string(),
  produtoIds: z
    .string()
    .transform((v) => v.split(',').filter(Boolean).map(Number))
    .pipe(z.array(z.number().int().positive()).max(200)),
  ignorarOrcamentoId: z.coerce.number().int().positive().optional(),
  ignorarContratoId: z.coerce.number().int().positive().optional(),
});

function enviarPdf(reply: FastifyReply, arquivo: { conteudo: Buffer; nome: string }) {
  return reply
    .header('content-type', 'application/pdf')
    .header('content-disposition', `inline; filename="${arquivo.nome}"`)
    .header('cache-control', 'private, no-store')
    .send(arquivo.conteudo);
}

export function rotasOrcamentos(app: FastifyInstance, servico: OrcamentosServico): void {
  app.get('/api/orcamentos', async (req) => servico.listar(validar(listarOrcamentosSchema, req.query)));
  app.get('/api/orcamentos/padroes', async () => servico.padroes());
  app.get('/api/orcamentos/produtos-disponiveis', async (req) =>
    servico.produtosDisponiveis(validar(consultaDisponibilidadeSchema, req.query)),
  );

  app.get('/api/orcamentos/disponibilidade', async (req) => {
    const q = validar(disponibilidadeEmLoteSchema, req.query);
    return servico.disponibilidadeDeProdutos(q.produtoIds, q.inicio, q.fim, { ignorarOrcamentoId: q.ignorarOrcamentoId, ignorarContratoId: q.ignorarContratoId });
  });

  app.get('/api/orcamentos/:id', async (req) => servico.obter(validar(idSchema, req.params).id));

  app.post('/api/orcamentos', async (req, reply) =>
    reply.code(201).send(servico.criar(validar(salvarOrcamentoSchema, req.body), req.usuario!.id)),
  );

  app.put('/api/orcamentos/:id', async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.editar(id, validar(salvarOrcamentoSchema, req.body));
  });

  app.delete('/api/orcamentos/:id', { preHandler: exigir('orcamentos.excluir') }, async (req, reply) => {
    await servico.excluir(validar(idSchema, req.params).id);
    return reply.code(204).send();
  });

  app.post('/api/orcamentos/:id/gerar-pdf', async (req) =>
    servico.gerarPdf(validar(idSchema, req.params).id, req.usuario!.id),
  );
  app.post('/api/orcamentos/:id/aprovar', async (req) => servico.aprovar(validar(idSchema, req.params).id));
  app.post('/api/orcamentos/:id/recusar', async (req) => servico.recusar(validar(idSchema, req.params).id));
  app.post('/api/orcamentos/:id/arquivar', async (req) => servico.arquivar(validar(idSchema, req.params).id));
  app.post('/api/orcamentos/:id/desarquivar', async (req) => servico.desarquivar(validar(idSchema, req.params).id));
  app.post('/api/orcamentos/:id/liberar-reserva', async (req) =>
    servico.liberarReserva(validar(idSchema, req.params).id),
  );

  app.get('/api/orcamentos/:id/pdf', async (req, reply) =>
    enviarPdf(reply, await servico.arquivoAtual(validar(idSchema, req.params).id)),
  );
}

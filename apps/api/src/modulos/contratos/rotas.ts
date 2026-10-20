import {
  encerrarContratoSchema,
  listarContratosSchema,
  renovarContratoSchema,
  salvarCondicoesSchema,
  salvarTestemunhasSchema,
  salvarContratoSchema,
  unidadesLivresSchema,
} from '@locagest/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { validar } from '../../validacao';
import type { ContratosServico } from './servico';
import { exigir } from '../auth/permissoes';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

/** Tipos aceitos no contrato assinado: o próprio arquivo vai no corpo da requisição (sem multipart). */
const TIPOS_ANEXO = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;

function enviarArquivo(reply: FastifyReply, arquivo: { conteudo: Buffer; nome: string; tipo: string }) {
  return reply
    .header('content-type', arquivo.tipo)
    .header('content-disposition', `inline; filename="${arquivo.nome}"`)
    .header('cache-control', 'private, no-store')
    .send(arquivo.conteudo);
}

export function rotasContratos(app: FastifyInstance, servico: ContratosServico, opcoes: { anexoMaxBytes: number }): void {
  for (const tipo of TIPOS_ANEXO) {
    if (!app.hasContentTypeParser(tipo)) {
      app.addContentTypeParser(tipo, { parseAs: 'buffer', bodyLimit: opcoes.anexoMaxBytes }, (_req, corpo, feito) => feito(null, corpo));
    }
  }

  app.get('/api/contratos', async (req) => servico.listar(validar(listarContratosSchema, req.query)));
  app.get('/api/contratos/padroes', async () => servico.padroes());
  app.get('/api/contratos/unidades-livres', async (req) => servico.unidadesLivres(validar(unidadesLivresSchema, req.query)));

  app.get('/api/contratos/:id', async (req) => servico.obter(validar(idSchema, req.params).id));

  app.post('/api/contratos', async (req, reply) =>
    reply.code(201).send(await servico.criar(validar(salvarContratoSchema, req.body), req.usuario!.id)),
  );

  app.put('/api/contratos/:id', async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.editar(id, validar(salvarContratoSchema, req.body));
  });

  app.put('/api/contratos/:id/condicoes', async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.salvarCondicoes(id, validar(salvarCondicoesSchema, req.body));
  });

  app.put('/api/contratos/:id/testemunhas', async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.salvarTestemunhas(id, validar(salvarTestemunhasSchema, req.body));
  });

  app.delete('/api/contratos/:id', { preHandler: exigir('contratos.excluir') }, async (req, reply) => {
    await servico.excluir(validar(idSchema, req.params).id);
    return reply.code(204).send();
  });

  app.get('/api/contratos/:id/previa', async (req) => servico.previa(validar(idSchema, req.params).id));

  app.post('/api/contratos/:id/gerar-pdf', async (req) => servico.gerarPdf(validar(idSchema, req.params).id, req.usuario!.id));
  app.post('/api/contratos/:id/ativar', async (req) => servico.ativar(validar(idSchema, req.params).id));
  app.post('/api/contratos/:id/arquivar', async (req) => servico.arquivar(validar(idSchema, req.params).id));
  app.post('/api/contratos/:id/desarquivar', async (req) => servico.desarquivar(validar(idSchema, req.params).id));
  app.post('/api/contratos/:id/cancelar', async (req) => servico.cancelar(validar(idSchema, req.params).id));

  app.post('/api/contratos/:id/encerrar', async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.encerrar(id, validar(encerrarContratoSchema, req.body ?? {}), req.usuario!.id);
  });

  app.post('/api/contratos/:id/renovar', async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.renovar(id, validar(renovarContratoSchema, req.body), req.usuario!.id);
  });

  // O nome original do arquivo vai no cabeçalho `x-nome-arquivo` (codificado com encodeURIComponent).
  app.put('/api/contratos/:id/assinado', { bodyLimit: opcoes.anexoMaxBytes }, async (req) => {
    const { id } = validar(idSchema, req.params);
    const cabecalho = req.headers['x-nome-arquivo'];
    let nome: string | undefined;
    try {
      nome = typeof cabecalho === 'string' ? decodeURIComponent(cabecalho) : undefined;
    } catch {
      nome = undefined;
    }
    return servico.anexarAssinado(id, Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), nome, req.usuario!.id);
  });

  app.get('/api/contratos/:id/pdf', async (req, reply) =>
    enviarArquivo(reply, await servico.arquivoAtual(validar(idSchema, req.params).id, 'contrato')),
  );
  app.get('/api/contratos/:id/assinado', async (req, reply) =>
    enviarArquivo(reply, await servico.arquivoAtual(validar(idSchema, req.params).id, 'contrato_assinado')),
  );
}

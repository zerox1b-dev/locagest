import { salvarEmpresaSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { semPermissao } from '../../erros';
import { podeFazer } from '../auth/permissoes';
import { validar } from '../../validacao';
import { FOTO_TAMANHO_MAXIMO, TIPOS_FOTO } from '../produtos/foto';
import type { EmpresaServico } from './servico';

export function rotasEmpresa(app: FastifyInstance, servico: EmpresaServico): void {
  // Todos leem (o cabeçalho dos PDFs e o lembrete usam); altera o administrador ou quem tem a permissão das configurações.
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/empresa') && req.method !== 'GET' && !podeFazer(req, 'admin.configuracoes')) throw semPermissao();
  });

  // O logotipo chega como o próprio arquivo no corpo da requisição (sem multipart), como a foto do produto.
  for (const tipo of TIPOS_FOTO) {
    if (!app.hasContentTypeParser(tipo)) {
      app.addContentTypeParser(tipo, { parseAs: 'buffer', bodyLimit: FOTO_TAMANHO_MAXIMO }, (_req, corpo, feito) => feito(null, corpo));
    }
  }

  app.get('/api/empresa', async () => servico.obter());
  app.put('/api/empresa', async (req) => servico.salvar(validar(salvarEmpresaSchema, req.body)));

  app.put('/api/empresa/logotipo', async (req) => servico.definirLogotipo(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)));
  app.get('/api/empresa/logotipo', async (_req, reply) => {
    const { conteudo, tipo } = await servico.logotipo();
    return reply.header('content-type', tipo).header('cache-control', 'private, max-age=300').send(conteudo);
  });
  app.delete('/api/empresa/logotipo', async () => servico.removerLogotipo());
}

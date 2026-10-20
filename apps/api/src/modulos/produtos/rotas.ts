import {
  categoriaSchema,
  criarAjusteSchema,
  criarProdutoSchema,
  criarUnidadesSchema,
  excluirUnidadesSchema,
  editarProdutoSchema,
  editarUnidadeSchema,
  listarProdutosSchema,
  listarUnidadesSchema,
  paginacaoSchema,
} from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { validar } from '../../validacao';
import { FOTO_TAMANHO_MAXIMO, TIPOS_FOTO, type FotosProdutoServico } from './foto';
import type { ProdutosServico } from './servico';
import { exigir, exigirUma } from '../auth/permissoes';

const idSchema = z.object({ id: z.coerce.number().int().positive() });
const sugestaoSchema = z.object({
  nome: z.string().trim().max(120).default(''),
  produtoId: z.coerce.number().int().positive().optional(),
});

export function rotasProdutos(app: FastifyInstance, servico: ProdutosServico, fotos: FotosProdutoServico): void {
  // A foto chega como o próprio arquivo no corpo da requisição (sem multipart).
  app.addContentTypeParser([...TIPOS_FOTO], { parseAs: 'buffer', bodyLimit: FOTO_TAMANHO_MAXIMO }, (_req, corpo, feito) =>
    feito(null, corpo),
  );

  // Categorias
  app.get('/api/categorias', async () => servico.listarCategorias());
  app.post('/api/categorias', { preHandler: exigir('produtos.criar') }, async (req, reply) =>
    reply.code(201).send(servico.criarCategoria(validar(categoriaSchema, req.body))),
  );
  app.put('/api/categorias/:id', { preHandler: exigir('produtos.editar') }, async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.renomearCategoria(id, validar(categoriaSchema, req.body));
  });
  app.delete('/api/categorias/:id', { preHandler: exigir('produtos.editar') }, async (req, reply) => {
    servico.excluirCategoria(validar(idSchema, req.params).id);
    return reply.code(204).send();
  });

  // Produtos
  app.get('/api/produtos', async (req) => servico.listar(validar(listarProdutosSchema, req.query)));

  app.get('/api/produtos/sugerir-prefixo', async (req) => {
    const { nome, produtoId } = validar(sugestaoSchema, req.query);
    return servico.sugerirPrefixo(nome, produtoId);
  });

  app.get('/api/produtos/:id', async (req) => servico.obter(validar(idSchema, req.params).id));

  app.post('/api/produtos', { preHandler: exigir('produtos.criar') }, async (req, reply) =>
    reply.code(201).send(servico.criar(validar(criarProdutoSchema, req.body))),
  );

  app.put('/api/produtos/:id', { preHandler: exigir('produtos.editar') }, async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.editar(id, validar(editarProdutoSchema, req.body));
  });

  app.delete('/api/produtos/:id', { preHandler: exigir('produtos.excluir') }, async (req, reply) => {
    await servico.excluir(validar(idSchema, req.params).id);
    return reply.code(204).send();
  });

  // Foto
  app.put('/api/produtos/:id/foto', { preHandler: exigirUma('produtos.criar', 'produtos.editar') }, async (req, reply) => {
    const { id } = validar(idSchema, req.params);
    await fotos.definir(id, Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
    return reply.code(204).send();
  });
  app.get('/api/produtos/:id/foto', async (req, reply) => {
    const { conteudo, tipo } = await fotos.obter(validar(idSchema, req.params).id);
    return reply.header('content-type', tipo).header('cache-control', 'private, max-age=31536000, immutable').send(conteudo);
  });
  app.delete('/api/produtos/:id/foto', { preHandler: exigir('produtos.editar') }, async (req, reply) => {
    await fotos.remover(validar(idSchema, req.params).id);
    return reply.code(204).send();
  });

  // Unidades
  app.get('/api/produtos/:id/unidades', async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.listarUnidades(id, validar(listarUnidadesSchema, req.query));
  });

  app.post('/api/produtos/:id/unidades', { preHandler: exigirUma('produtos.criar', 'produtos.editar') }, async (req, reply) => {
    const { id } = validar(idSchema, req.params);
    return reply.code(201).send(servico.criarUnidades(id, validar(criarUnidadesSchema, req.body)));
  });

  app.post('/api/produtos/:id/unidades/excluir', { preHandler: exigir('produtos.editar') }, async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.excluirUnidades(id, validar(excluirUnidadesSchema, req.body));
  });

  app.put('/api/unidades/:id', { preHandler: exigir('produtos.editar') }, async (req) => {
    const { id } = validar(idSchema, req.params);
    return servico.editarUnidade(id, validar(editarUnidadeSchema, req.body));
  });

  app.delete('/api/unidades/:id', { preHandler: exigir('produtos.editar') }, async (req, reply) => {
    servico.excluirUnidade(validar(idSchema, req.params).id);
    return reply.code(204).send();
  });

  // Ajustes de estoque (produtos por quantidade)
  app.get('/api/produtos/:id/ajustes', async (req) => {
    const { id } = validar(idSchema, req.params);
    const { pagina, porPagina } = validar(paginacaoSchema, req.query);
    return servico.listarAjustes(id, pagina, porPagina);
  });

  app.post('/api/produtos/:id/ajustes', { preHandler: exigir('produtos.editar') }, async (req, reply) => {
    const { id } = validar(idSchema, req.params);
    const produto = servico.criarAjuste(id, validar(criarAjusteSchema, req.body), req.usuario!.id);
    return reply.code(201).send(produto);
  });
}

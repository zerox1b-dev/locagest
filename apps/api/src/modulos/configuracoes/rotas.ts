import { aparenciaSchema, salvarConfiguracaoInicialSchema, salvarPadroesSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { semPermissao } from '../../erros';
import { podeFazer } from '../auth/permissoes';
import { validar } from '../../validacao';
import type { ConfiguracoesServico } from './servico';

export function rotasConfiguracoes(app: FastifyInstance, servico: ConfiguracoesServico): void {
  // Administrador, ou perfil com a permissão das configurações do sistema.
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/configuracoes') && !podeFazer(req, 'admin.configuracoes')) throw semPermissao();
  });

  app.get('/api/configuracoes', async () => servico.obter());
  app.put('/api/configuracoes/padroes', async (req) => servico.salvarPadroes(validar(salvarPadroesSchema, req.body)));
  app.put('/api/configuracoes/configuracao-inicial', async (req) => ({
    configuracaoInicial: servico.salvarConfiguracaoInicial(validar(salvarConfiguracaoInicialSchema, req.body).estado),
  }));
  app.put('/api/configuracoes/aparencia', async (req) => servico.salvarAparencia(validar(aparenciaSchema, req.body)));

  // Pública: cor, fonte e arredondamento valem também na tela de login (não há nada sigiloso aqui).
  app.get('/api/aparencia', async (_req, reply) => reply.header('cache-control', 'no-cache').send(servico.aparencia()));
}

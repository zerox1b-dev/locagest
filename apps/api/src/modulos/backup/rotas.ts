import { salvarAgendamentoBackupSchema } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import type { Readable } from 'node:stream';
import { ErroNegocio, semPermissao } from '../../erros';
import { podeFazer } from '../auth/permissoes';
import { validar } from '../../validacao';
import type { BackupServico } from './servico';

const TIPOS_DO_ENVIO = ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'];

export function rotasBackup(app: FastifyInstance, servico: BackupServico): void {
  // Backup e restauração mexem em todos os dados (inclusive pessoais): administrador, ou perfil com a permissão de dados e backup.
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/backup') && !podeFazer(req, 'admin.dados')) throw semPermissao();
  });

  // O arquivo chega como o próprio corpo da requisição e é lido em fluxo (pode ter centenas de MB).
  for (const tipo of TIPOS_DO_ENVIO) {
    if (!app.hasContentTypeParser(tipo)) app.addContentTypeParser(tipo, (_req, corpo, feito) => feito(null, corpo));
  }

  app.get('/api/backup/estado', async () => servico.estado());

  app.get('/api/backup', async (_req, reply) => {
    const { nome, fluxo } = await servico.criar();
    return reply
      .header('content-type', 'application/zip')
      .header('content-disposition', `attachment; filename="${nome}"`)
      .header('cache-control', 'no-store')
      .send(fluxo);
  });

  // Backup automático em pasta: a agenda, salvar a agenda e fazer um agora.
  app.get('/api/backup/agendamento', async () => servico.agendamento());
  app.put('/api/backup/agendamento', async (req) => servico.salvarAgendamento(validar(salvarAgendamentoBackupSchema, req.body)));
  app.post('/api/backup/agendamento/executar', async () => servico.executarAgora());

  app.post('/api/backup/restaurar', async (req) => {
    const corpo = req.body as Readable | undefined;
    if (!corpo || typeof (corpo as Readable).pipe !== 'function') throw new ErroNegocio('Envie o arquivo de backup (.zip).', 400);
    return servico.receber(corpo);
  });

  app.delete('/api/backup/restauracao', async () => servico.cancelar());
}

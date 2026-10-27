import { NOME_ARQUIVO_MANUAL_EDITOR } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../../db/conexao';
import type { GeradorPdf } from '../../pdf/gerador';
import { aparenciaDoPdf } from '../../pdf/comum';
import { manualEditorHtml } from '../../pdf/manual-editor-html';

/** Ajuda do sistema. Só leitura e sem dados de clientes, então vale para qualquer usuário logado. */
export function rotasAjuda(app: FastifyInstance, db: Db, gerador: GeradorPdf): void {
  app.get('/api/ajuda/manual-editor.pdf', async (_req, reply) => {
    const pdf = await gerador.gerar(manualEditorHtml(aparenciaDoPdf(db)), { rodape: 'Manual do editor de modelos de contrato' });
    return reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', `attachment; filename="${NOME_ARQUIVO_MANUAL_EDITOR}"`)
      .header('cache-control', 'private, no-store')
      .send(pdf);
  });
}

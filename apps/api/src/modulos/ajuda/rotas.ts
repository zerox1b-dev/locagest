import { formatarDataIso, NOME_ARQUIVO_MANUAL_EDITOR } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import type { Armazenamento } from '../../armazenamento/armazenamento';
import type { Db } from '../../db/conexao';
import type { Relogio } from '../sistema/relogio';
import { aparenciaDoPdf, carregarEmpresaPdf } from '../../pdf/comum';
import type { GeradorPdf } from '../../pdf/gerador';
import { manualEditorHtml } from '../../pdf/manual-editor-html';

interface Deps {
  db: Db;
  gerador: GeradorPdf;
  armazenamento: Armazenamento;
  versao: string;
  relogio: Relogio;
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** Ajuda do sistema. Só leitura e sem dados de clientes, então vale para qualquer usuário logado. */
export function rotasAjuda(app: FastifyInstance, { db, gerador, armazenamento, versao, relogio }: Deps): void {
  app.get('/api/ajuda/manual-editor.pdf', async (_req, reply) => {
    const agora = relogio();
    const html = manualEditorHtml({
      aparencia: aparenciaDoPdf(db),
      empresa: await carregarEmpresaPdf(db, armazenamento),
      versao,
      geradoEm: formatarDataIso(`${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`),
    });
    const pdf = await gerador.gerar(html, { rodape: 'LocaGest - Manual do editor de modelos de contrato' });
    return reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', `attachment; filename="${NOME_ARQUIVO_MANUAL_EDITOR}"`)
      .header('cache-control', 'private, no-store')
      .send(pdf);
  });
}

import type { Armazenamento } from '../../armazenamento/armazenamento';
import type { Db } from '../../db/conexao';
import { naoEncontrado } from '../../erros';
import { ContratosRepositorio } from '../contratos/repositorio';
import { nomeDoArquivo, tipoPorCaminho } from '../contratos/servico';
import { OrcamentosRepositorio } from '../orcamentos/repositorio';

/** Download de qualquer PDF ou anexo gerado pelo sistema (orçamento, contrato e contrato assinado). */
export class DocumentosServico {
  constructor(
    private readonly db: Db,
    private readonly armazenamento: Armazenamento,
  ) {}

  async arquivo(documentoId: number): Promise<{ conteudo: Buffer; nome: string; tipo: string }> {
    const orcamentos = new OrcamentosRepositorio(this.db);
    const doc = orcamentos.documentoPorId(documentoId);
    if (!doc) throw naoEncontrado('Documento');

    let nome: string;
    if (doc.tipo === 'orcamento') {
      const o = orcamentos.porId(doc.referenciaId);
      if (!o) throw naoEncontrado('Documento');
      nome = `${o.numero}${doc.versao > 1 ? `-v${doc.versao}` : ''}.pdf`;
    } else {
      const c = new ContratosRepositorio(this.db).porId(doc.referenciaId);
      if (!c) throw naoEncontrado('Documento');
      nome = nomeDoArquivo(c.numero, doc.tipo, doc.versao, doc.caminho);
    }
    const conteudo = await this.armazenamento.ler(doc.caminho);
    if (!conteudo) throw naoEncontrado('Arquivo');
    return { conteudo, nome, tipo: tipoPorCaminho(doc.caminho) };
  }
}

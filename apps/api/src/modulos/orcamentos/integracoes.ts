import type { HistoricoItemDto, Pagina } from '@locagest/shared';
import type { Db } from '../../db/conexao';
import type { HistoricoCliente, VinculosCliente } from '../clientes/servico';
import type { Vinculos } from '../produtos/servico';
import { OrcamentosRepositorio } from './repositorio';

/** Cliente e produto que já estão em algum orçamento não podem ser excluídos (só desativados). */
export class VinculosOrcamentos implements Vinculos, VinculosCliente {
  constructor(private readonly db: Db) {}

  produtoVinculado(produtoId: number): boolean {
    return new OrcamentosRepositorio(this.db).produtoTemOrcamento(produtoId);
  }

  // Os orçamentos reservam quantidades, não unidades específicas; as unidades só ficam vinculadas a contratos.
  unidadeVinculada(): boolean {
    return false;
  }

  clienteVinculado(clienteId: number): boolean {
    return new OrcamentosRepositorio(this.db).clienteTemOrcamento(clienteId);
  }
}

/** Pasta do cliente: PDFs de orçamento gerados e aprovações, do mais recente ao mais antigo. */
export class HistoricoOrcamentos implements HistoricoCliente {
  constructor(private readonly db: Db) {}

  listar(clienteId: number, pagina: number, porPagina: number): Pagina<HistoricoItemDto> {
    const { pdfs, aprovacoes, total } = new OrcamentosRepositorio(this.db).eventosDoCliente(clienteId, pagina * porPagina);
    const eventos: HistoricoItemDto[] = [
      ...pdfs.map((p) => ({
        tipo: 'orcamento' as const,
        titulo: `Orçamento ${p.numero} gerado`,
        descricao: p.versao > 1 ? `Nova versão (${p.versao})` : null,
        em: p.em,
        arquivoUrl: `/api/documentos/${p.id}/arquivo`,
      })),
      ...aprovacoes.map((a) => ({
        tipo: 'orcamento' as const,
        titulo: `Orçamento ${a.numero} aprovado`,
        descricao: null,
        em: a.em!,
        arquivoUrl: null,
      })),
    ].sort((x, y) => (x.em < y.em ? 1 : x.em > y.em ? -1 : 0));
    return { itens: eventos.slice((pagina - 1) * porPagina, pagina * porPagina), total, pagina, porPagina };
  }
}

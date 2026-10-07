import type { HistoricoItemDto, Pagina } from '@locagest/shared';
import type { Db } from '../db/conexao';
import type { HistoricoCliente, VinculosCliente } from './clientes/servico';
import { ContratosRepositorio } from './contratos/repositorio';
import type { VinculosModelo } from './modelos-contrato/servico';
import { OrcamentosRepositorio } from './orcamentos/repositorio';
import type { Vinculos } from './produtos/servico';

/**
 * Cliente, produto, unidade e modelo que já estão em algum orçamento ou contrato não podem ser
 * excluídos (só desativados ou baixados); o que está em documento antigo precisa continuar existindo.
 */
export class VinculosDeDocumentos implements Vinculos, VinculosCliente, VinculosModelo {
  constructor(private readonly db: Db) {}

  private get orcamentos() {
    return new OrcamentosRepositorio(this.db);
  }
  private get contratos() {
    return new ContratosRepositorio(this.db);
  }

  produtoVinculado(produtoId: number): boolean {
    return this.orcamentos.produtoTemOrcamento(produtoId) || this.contratos.produtoTemContrato(produtoId);
  }

  // Os orçamentos reservam quantidades, não unidades específicas; as unidades só ficam vinculadas a contratos.
  unidadeVinculada(unidadeId: number): boolean {
    return this.contratos.unidadeEmContrato(unidadeId);
  }

  clienteVinculado(clienteId: number): boolean {
    return this.orcamentos.clienteTemOrcamento(clienteId) || this.contratos.clienteTemContrato(clienteId);
  }

  modeloEmUso(modeloId: number): boolean {
    return this.contratos.modeloEmUso(modeloId);
  }
}

/** Pasta do cliente: orçamentos e contratos (PDFs, aprovações, ativação, anexos), do mais recente ao mais antigo. */
export class HistoricoDoCliente implements HistoricoCliente {
  constructor(private readonly db: Db) {}

  listar(clienteId: number, pagina: number, porPagina: number): Pagina<HistoricoItemDto> {
    // Cada fonte devolve até `pagina × porPagina` eventos: o bastante para montar qualquer página depois de misturar.
    const limite = pagina * porPagina;
    const orcamentos = this.eventosDeOrcamentos(clienteId, limite);
    const contratos = new ContratosRepositorio(this.db).eventosDoCliente(clienteId, limite);
    const eventos = [...orcamentos.eventos, ...contratos.eventos].sort((x, y) => (x.em < y.em ? 1 : x.em > y.em ? -1 : 0));
    return {
      itens: eventos.slice((pagina - 1) * porPagina, pagina * porPagina),
      total: orcamentos.total + contratos.total,
      pagina,
      porPagina,
    };
  }

  private eventosDeOrcamentos(clienteId: number, limite: number): { eventos: HistoricoItemDto[]; total: number } {
    const { pdfs, aprovacoes, total } = new OrcamentosRepositorio(this.db).eventosDoCliente(clienteId, limite);
    return {
      total,
      eventos: [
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
      ],
    };
  }
}

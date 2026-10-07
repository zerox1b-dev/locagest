import type { Executor } from '../../db/conexao';
import type { EstoqueEmContratos } from '../estoque/disponibilidade';
import { ContratosRepositorio } from './repositorio';

/** Estoque comprometido em contratos `gerado` e `ativo` (inclusive ativos vencidos e ainda não encerrados). */
export class ContratosEstoque implements EstoqueEmContratos {
  constructor(
    private readonly db: Executor,
    /** "Hoje" ("AAAA-MM-DD"): um contrato ativo vencido segura o estoque até ser encerrado. */
    private readonly hoje: () => string,
  ) {}

  quantidadeEmContratos(produtoIds: number[], inicio: string, fim: string, ignorarContratoId?: number): Map<number, number> {
    return new ContratosRepositorio(this.db).quantidadeEmContratos(produtoIds, inicio, fim, this.hoje(), ignorarContratoId);
  }
}

import { and, eq, inArray, isNull, lte, gte, ne, sum, type SQL } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { orcamentoItens, orcamentos, produtos } from '../../db/schema';
import { ProdutosRepositorio } from '../produtos/repositorio';


/**
 * Quanto de cada produto está comprometido em contratos `gerado`/`ativo` no período.
 * Os contratos chegam na etapa 6, que troca esta implementação.
 */
export interface EstoqueEmContratos {
  quantidadeEmContratos(
    produtoIds: number[],
    inicio: string,
    fim: string,
    ignorarContratoId?: number,
  ): Map<number, number>;
}
export const semContratos: EstoqueEmContratos = { quantidadeEmContratos: () => new Map() };

export interface Disponibilidade {
  /** Estoque físico utilizável: ativo, fora de manutenção e baixa. */
  emEstoque: number;
  /** Reservado por orçamentos aprovados (reserva ativa) que se sobrepõem ao período. */
  reservado: number;
  /** Em contratos gerados ou ativos que se sobrepõem ao período. */
  emContratos: number;
  /** O que sobra para um novo orçamento ou contrato (nunca negativo). */
  disponivel: number;
}

export interface OpcoesDisponibilidade {
  /** Ao editar um orçamento, ele não bloqueia a si mesmo. */
  ignorarOrcamentoId?: number;
  ignorarContratoId?: number;
}

/**
 * Consulta central de disponibilidade (a única que existe: orçamento, contrato e telas usam esta).
 *
 *   disponível = estoque utilizável
 *              − orçamentos aprovados com reserva ativa que se sobrepõem ao período
 *              − contratos gerados/ativos que se sobrepõem ao período
 *
 * Sobreposição inclusiva nas pontas (`inicio_a <= fim_b E inicio_b <= fim_a`): o dia da
 * devolução continua bloqueado. A reserva expira pela data (`hoje <= reserva_aprovacao_ate`),
 * sem depender de nenhuma rotina agendada.
 */
export class DisponibilidadeServico {
  constructor(
    private readonly db: Executor,
    private readonly contratos: EstoqueEmContratos = semContratos,
  ) {}

  /** Condição SQL de "orçamento com reserva ativa hoje". */
  static reservaAtiva(hoje: string): SQL {
    return and(
      eq(orcamentos.status, 'aprovado'),
      isNull(orcamentos.reservaLiberadaEm),
      gte(orcamentos.reservaAprovacaoAte, hoje),
    )!;
  }

  consultar(
    produtoIds: number[],
    inicio: string,
    fim: string,
    hoje: string,
    opcoes: OpcoesDisponibilidade = {},
  ): Map<number, Disponibilidade> {
    const resultado = new Map<number, Disponibilidade>();
    if (produtoIds.length === 0) return resultado;

    const repo = new ProdutosRepositorio(this.db);
    const dadosProdutos = this.db
      .select({ id: produtos.id, controle: produtos.controle, total: produtos.quantidadeTotal })
      .from(produtos)
      .where(inArray(produtos.id, produtoIds))
      .all();
    const unidades = repo.contagemUnidades(produtoIds);
    const ajustes = repo.totaisAjustes(produtoIds);

    const filtros = [
      DisponibilidadeServico.reservaAtiva(hoje),
      lte(orcamentos.inicioPrevisto, fim),
      gte(orcamentos.fimPrevisto, inicio),
      inArray(orcamentoItens.produtoId, produtoIds),
    ];
    if (opcoes.ignorarOrcamentoId !== undefined) filtros.push(ne(orcamentos.id, opcoes.ignorarOrcamentoId));
    const reservas = new Map(
      this.db
        .select({ produtoId: orcamentoItens.produtoId, soma: sum(orcamentoItens.quantidade) })
        .from(orcamentoItens)
        .innerJoin(orcamentos, eq(orcamentos.id, orcamentoItens.orcamentoId))
        .where(and(...filtros))
        .groupBy(orcamentoItens.produtoId)
        .all()
        .map((l) => [l.produtoId, Number(l.soma ?? 0)] as const),
    );

    const emContratos = this.contratos.quantidadeEmContratos(produtoIds, inicio, fim, opcoes.ignorarContratoId);

    for (const p of dadosProdutos) {
      let emEstoque: number;
      if (p.controle === 'unidade') {
        emEstoque = unidades.get(p.id)?.ativo ?? 0;
      } else {
        const a = ajustes.get(p.id);
        emEstoque = Math.max(0, p.total - (a?.manutencaoAberta ?? 0) - (a?.baixas ?? 0));
      }
      const reservado = reservas.get(p.id) ?? 0;
      const contratado = emContratos.get(p.id) ?? 0;
      resultado.set(p.id, {
        emEstoque,
        reservado,
        emContratos: contratado,
        disponivel: Math.max(0, emEstoque - reservado - contratado),
      });
    }
    return resultado;
  }
}

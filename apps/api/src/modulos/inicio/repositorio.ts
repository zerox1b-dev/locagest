import { and, count, desc, eq, inArray, isNotNull, like, lte, sql, sum } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { clientes, configuracoes, contratos, orcamentoItens, orcamentos, produtos, unidades } from '../../db/schema';
import { DisponibilidadeServico } from '../estoque/disponibilidade';

/** Consultas da tela inicial. Só leitura, exceto o arranjo dos blocos (guardado em `configuracoes`). */
export class InicioRepositorio {
  constructor(private readonly db: Executor) {}

  // ---- Arranjo dos blocos -------------------------------------------------------------------

  lerConfig(chave: string): string | undefined {
    return this.db.select().from(configuracoes).where(eq(configuracoes.chave, chave)).get()?.valor;
  }

  gravarConfig(chave: string, valor: string, agora: string): void {
    this.db
      .insert(configuracoes)
      .values({ chave, valor, atualizadoEm: agora })
      .onConflictDoUpdate({ target: configuracoes.chave, set: { valor, atualizadoEm: agora } })
      .run();
  }

  apagarConfig(chave: string): void {
    this.db.delete(configuracoes).where(eq(configuracoes.chave, chave)).run();
  }

  // ---- Resumo do mês ------------------------------------------------------------------------

  /** Soma dos contratos gerados no mês ("AAAA-MM"); rascunho e cancelado não contam. */
  valorContratadoNoMes(mes: string): number {
    const linha = this.db
      .select({ total: sum(contratos.totalCentavos) })
      .from(contratos)
      .where(and(like(contratos.geradoEm, `${mes}%`), inArray(contratos.status, ['gerado', 'ativo', 'encerrado'])))
      .get();
    return Number(linha?.total ?? 0);
  }

  orcamentosAprovadosNoMes(mes: string): number {
    return this.db.select({ n: count() }).from(orcamentos).where(like(orcamentos.aprovadoEm, `${mes}%`)).get()?.n ?? 0;
  }

  orcamentosEmAberto(): number {
    return this.db.select({ n: count() }).from(orcamentos).where(eq(orcamentos.status, 'gerado')).get()?.n ?? 0;
  }

  /** Reservas ativas hoje cujo último dia cai até `limite` (inclusive). */
  reservasAteData(hoje: string, limite: string): number {
    return (
      this.db
        .select({ n: count() })
        .from(orcamentos)
        .where(and(DisponibilidadeServico.reservaAtiva(hoje), lte(orcamentos.reservaAprovacaoAte, limite)))
        .get()?.n ?? 0
    );
  }

  /** Quantidade de cada produto segurada por orçamentos aprovados com reserva ativa, seja qual for o período deles. */
  reservasAtivasPorProduto(hoje: string): Map<number, number> {
    return new Map(
      this.db
        .select({ produtoId: orcamentoItens.produtoId, soma: sum(orcamentoItens.quantidade) })
        .from(orcamentoItens)
        .innerJoin(orcamentos, eq(orcamentos.id, orcamentoItens.orcamentoId))
        .where(DisponibilidadeServico.reservaAtiva(hoje))
        .groupBy(orcamentoItens.produtoId)
        .all()
        .map((l) => [l.produtoId, Number(l.soma ?? 0)] as const),
    );
  }

  // ---- Contratos ativos no tempo ------------------------------------------------------------

  /** Contratos que foram ativados e não terminaram antes de `desde` ("AAAA-MM-DD"): é o bastante para contar por mês. */
  periodosAtivos(desde: string): { ativadoEm: string; fimEm: string | null }[] {
    return this.db
      .select({
        ativadoEm: contratos.ativadoEm,
        encerradoEm: contratos.encerradoEm,
        canceladoEm: contratos.canceladoEm,
      })
      .from(contratos)
      .where(
        and(
          isNotNull(contratos.ativadoEm),
          sql`coalesce(${contratos.encerradoEm}, ${contratos.canceladoEm}, '9999-12-31') >= ${desde}`,
        ),
      )
      .all()
      .map((l) => ({ ativadoEm: l.ativadoEm!, fimEm: l.encerradoEm ?? l.canceladoEm }));
  }

  // ---- Estoque ------------------------------------------------------------------------------

  idsDeProdutosAtivos(): number[] {
    return this.db
      .select({ id: produtos.id })
      .from(produtos)
      .where(eq(produtos.ativo, true))
      .all()
      .map((p) => p.id);
  }

  idsDeProdutosPorQuantidade(ids: number[]): number[] {
    if (ids.length === 0) return [];
    return this.db
      .select({ id: produtos.id })
      .from(produtos)
      .where(and(inArray(produtos.id, ids), eq(produtos.controle, 'quantidade')))
      .all()
      .map((p) => p.id);
  }

  unidadesEmManutencao(limite: number): { codigo: string; nome: string; observacoes: string | null }[] {
    return this.db
      .select({ codigo: unidades.codigo, nome: produtos.nome, observacoes: unidades.observacoes })
      .from(unidades)
      .innerJoin(produtos, eq(produtos.id, unidades.produtoId))
      .where(eq(unidades.estado, 'manutencao'))
      .orderBy(desc(unidades.atualizadoEm), desc(unidades.id))
      .limit(limite)
      .all();
  }

  nomesDeProdutos(ids: number[]): Map<number, { prefixo: string; nome: string }> {
    if (ids.length === 0) return new Map();
    return new Map(
      this.db
        .select({ id: produtos.id, prefixo: produtos.prefixo, nome: produtos.nome })
        .from(produtos)
        .where(inArray(produtos.id, ids))
        .all()
        .map((p) => [p.id, { prefixo: p.prefixo, nome: p.nome }] as const),
    );
  }

  // ---- Orçamentos ---------------------------------------------------------------------------

  orcamentosRecentes(limite: number) {
    return this.db
      .select({
        id: orcamentos.id,
        numero: orcamentos.numero,
        clienteNome: clientes.nome,
        totalCentavos: orcamentos.totalCentavos,
        status: orcamentos.status,
        reservaAprovacaoAte: orcamentos.reservaAprovacaoAte,
        reservaLiberadaEm: orcamentos.reservaLiberadaEm,
      })
      .from(orcamentos)
      .innerJoin(clientes, eq(clientes.id, orcamentos.clienteId))
      .orderBy(desc(orcamentos.criadoEm), desc(orcamentos.id))
      .limit(limite)
      .all();
  }
}

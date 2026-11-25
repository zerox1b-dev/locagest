import type { ListarModelosParams } from '@locagest/shared';
import { and, asc, count, desc, eq, ne, sql, type SQL } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { modelosContrato, type ModeloContratoRow } from '../../db/schema';

export type NovoModeloRow = typeof modelosContrato.$inferInsert;

export class ModelosContratoRepositorio {
  constructor(private readonly db: Executor) {}

  listar(params: ListarModelosParams, termoBusca: string | null): { linhas: ModeloContratoRow[]; total: number } {
    const filtros: SQL[] = [];
    if (params.situacao === 'ativos') filtros.push(eq(modelosContrato.ativo, true));
    if (params.situacao === 'inativos') filtros.push(eq(modelosContrato.ativo, false));
    if (termoBusca) {
      // Escapa % e _ para o texto digitado não virar curinga.
      filtros.push(sql`${modelosContrato.nomeBusca} like ${`%${termoBusca.replace(/[\\%_]/g, '\\$&')}%`} escape '\\'`);
    }
    const onde = filtros.length > 0 ? and(...filtros) : undefined;

    const total = this.db.select({ n: count() }).from(modelosContrato).where(onde).get()?.n ?? 0;
    const linhas = this.db
      .select()
      .from(modelosContrato)
      .where(onde)
      .orderBy(desc(modelosContrato.padrao), asc(modelosContrato.nomeBusca))
      .limit(params.porPagina)
      .offset((params.pagina - 1) * params.porPagina)
      .all();
    return { linhas, total };
  }

  porId(id: number): ModeloContratoRow | undefined {
    return this.db.select().from(modelosContrato).where(eq(modelosContrato.id, id)).get();
  }

  porNomeBusca(nomeBusca: string, ignorarId?: number): ModeloContratoRow | undefined {
    const filtros = [eq(modelosContrato.nomeBusca, nomeBusca)];
    if (ignorarId !== undefined) filtros.push(ne(modelosContrato.id, ignorarId));
    return this.db.select().from(modelosContrato).where(and(...filtros)).get();
  }

  existePadrao(): boolean {
    return this.db.select({ id: modelosContrato.id }).from(modelosContrato).where(eq(modelosContrato.padrao, true)).get() !== undefined;
  }

  /** Troca o texto do modelo padrão só se ele ainda for exatamente o original (quem editou o padrão não é tocado). */
  converterCorpoDoPadrao(antigo: string, novo: string): boolean {
    const atual = this.db.select({ id: modelosContrato.id, corpo: modelosContrato.corpo, versao: modelosContrato.versao }).from(modelosContrato).where(eq(modelosContrato.padrao, true)).get();
    if (!atual || atual.corpo !== antigo || atual.corpo === novo) return false;
    return this.db.update(modelosContrato).set({ corpo: novo, versao: atual.versao + 1 }).where(eq(modelosContrato.id, atual.id)).returning({ id: modelosContrato.id }).all().length > 0;
  }

  inserir(valores: NovoModeloRow): ModeloContratoRow {
    return this.db.insert(modelosContrato).values(valores).returning().get();
  }

  atualizar(id: number, valores: Partial<NovoModeloRow>): ModeloContratoRow | undefined {
    return this.db.update(modelosContrato).set(valores).where(eq(modelosContrato.id, id)).returning().get();
  }

  excluir(id: number): void {
    this.db.delete(modelosContrato).where(eq(modelosContrato.id, id)).run();
  }
}

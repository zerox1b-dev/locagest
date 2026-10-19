import type { ListarProdutosParams, ListarUnidadesParams, Periodo } from '@locagest/shared';
import { normalizarBusca } from '@locagest/shared';
import { and, asc, count, desc, eq, exists, inArray, ne, or, sql, sum, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import {
  categorias,
  estoqueAjustes,
  produtoPrecos,
  produtos,
  unidades,
  usuarios,
  type AjusteRow,
  type CategoriaRow,
  type ProdutoRow,
  type UnidadeRow,
} from '../../db/schema';

/** Escapa % e _ para a busca por trecho não tratar o texto digitado como curinga. */
const contem = (coluna: SQLWrapper, termo: string): SQL =>
  sql`${coluna} like ${`%${termo.replace(/[\\%_]/g, '\\$&')}%`} escape '\\'`;
const comecaCom = (coluna: SQLWrapper, termo: string): SQL =>
  sql`${coluna} like ${`${termo.replace(/[\\%_]/g, '\\$&')}%`} escape '\\'`;

export type ProdutoComCategoria = { produto: ProdutoRow; categoriaNome: string | null };
export type ContagemUnidades = { ativo: number; manutencao: number; baixa: number };
export type TotaisAjustes = { manutencaoAberta: number; baixas: number };

export class ProdutosRepositorio {
  constructor(private readonly db: Executor) {}

  // ---------- Categorias ----------

  listarCategorias(): { categoria: CategoriaRow; produtos: number }[] {
    return this.db
      .select({ categoria: categorias, produtos: count(produtos.id) })
      .from(categorias)
      .leftJoin(produtos, eq(produtos.categoriaId, categorias.id))
      .groupBy(categorias.id)
      .orderBy(asc(categorias.nome))
      .all();
  }

  categoriaPorId(id: number): CategoriaRow | undefined {
    return this.db.select().from(categorias).where(eq(categorias.id, id)).get();
  }

  categoriaPorNome(nome: string, ignorarId?: number): CategoriaRow | undefined {
    const filtros = [sql`lower(${categorias.nome}) = ${nome.toLowerCase()}`];
    if (ignorarId !== undefined) filtros.push(ne(categorias.id, ignorarId));
    return this.db.select().from(categorias).where(and(...filtros)).get();
  }

  criarCategoria(nome: string): CategoriaRow {
    return this.db
      .insert(categorias)
      .values({ nome, criadoEm: new Date().toISOString() })
      .returning()
      .get();
  }

  renomearCategoria(id: number, nome: string): CategoriaRow | undefined {
    return this.db.update(categorias).set({ nome }).where(eq(categorias.id, id)).returning().get();
  }

  excluirCategoria(id: number): void {
    this.db.delete(categorias).where(eq(categorias.id, id)).run();
  }

  produtosDaCategoria(id: number): number {
    return this.db.select({ n: count() }).from(produtos).where(eq(produtos.categoriaId, id)).get()?.n ?? 0;
  }

  // ---------- Produtos ----------

  private filtrosListagem(p: ListarProdutosParams): SQL | undefined {
    const filtros: SQL[] = [];
    if (p.situacao === 'ativos') filtros.push(eq(produtos.ativo, true));
    if (p.situacao === 'inativos') filtros.push(eq(produtos.ativo, false));
    if (p.categoriaId !== undefined) filtros.push(eq(produtos.categoriaId, p.categoriaId));
    if (p.controle) filtros.push(eq(produtos.controle, p.controle));
    if (p.busca) {
      const termo = normalizarBusca(p.busca);
      const unidadesDoProduto = this.db
        .select({ um: sql`1` })
        .from(unidades)
        .where(
          and(
            eq(unidades.produtoId, produtos.id),
            or(comecaCom(sql`lower(${unidades.codigo})`, termo), comecaCom(sql`lower(${unidades.patrimonio})`, termo)),
          ),
        );
      filtros.push(
        or(
          contem(produtos.nomeBusca, termo),
          contem(produtos.marcaBusca, termo),
          comecaCom(sql`lower(${produtos.prefixo})`, termo),
          exists(unidadesDoProduto),
        )!,
      );
    }
    return filtros.length ? and(...filtros) : undefined;
  }

  listarProdutos(p: ListarProdutosParams): { linhas: ProdutoComCategoria[]; total: number } {
    const onde = this.filtrosListagem(p);
    const sentido = p.direcao === 'desc' ? desc : asc;
    const ordem =
      p.ordem === 'codigo'
        ? [sentido(produtos.prefixo)]
        : p.ordem === 'categoria'
          ? [sentido(categorias.nome), asc(produtos.nomeBusca)]
          : [sentido(produtos.nomeBusca), asc(produtos.id)];

    const linhas = this.db
      .select({ produto: produtos, categoriaNome: categorias.nome })
      .from(produtos)
      .leftJoin(categorias, eq(categorias.id, produtos.categoriaId))
      .where(onde)
      .orderBy(...ordem)
      .limit(p.porPagina)
      .offset((p.pagina - 1) * p.porPagina)
      .all();
    const total = this.db.select({ n: count() }).from(produtos).where(onde).get()?.n ?? 0;
    return { linhas, total };
  }

  produtoPorId(id: number): ProdutoComCategoria | undefined {
    return this.db
      .select({ produto: produtos, categoriaNome: categorias.nome })
      .from(produtos)
      .leftJoin(categorias, eq(categorias.id, produtos.categoriaId))
      .where(eq(produtos.id, id))
      .get();
  }

  prefixosUsados(ignorarProdutoId?: number): Set<string> {
    const base = this.db.select({ prefixo: produtos.prefixo }).from(produtos);
    const linhas = ignorarProdutoId === undefined ? base.all() : base.where(ne(produtos.id, ignorarProdutoId)).all();
    return new Set(linhas.map((l) => l.prefixo));
  }

  prefixoEmUso(prefixo: string, ignorarProdutoId?: number): boolean {
    const filtros = [eq(produtos.prefixo, prefixo)];
    if (ignorarProdutoId !== undefined) filtros.push(ne(produtos.id, ignorarProdutoId));
    return this.db.select({ id: produtos.id }).from(produtos).where(and(...filtros)).get() !== undefined;
  }

  inserirProduto(dados: typeof produtos.$inferInsert): ProdutoRow {
    return this.db.insert(produtos).values(dados).returning().get();
  }

  atualizarProduto(id: number, dados: Partial<typeof produtos.$inferInsert>): ProdutoRow | undefined {
    return this.db
      .update(produtos)
      .set({ ...dados, atualizadoEm: new Date().toISOString() })
      .where(eq(produtos.id, id))
      .returning()
      .get();
  }

  excluirProduto(id: number): void {
    this.db.delete(produtos).where(eq(produtos.id, id)).run();
  }

  // ---------- Preços ----------

  precosDosProdutos(ids: number[]): Map<number, Partial<Record<Periodo, number>>> {
    const mapa = new Map<number, Partial<Record<Periodo, number>>>();
    if (ids.length === 0) return mapa;
    for (const l of this.db.select().from(produtoPrecos).where(inArray(produtoPrecos.produtoId, ids)).all()) {
      mapa.set(l.produtoId, { ...mapa.get(l.produtoId), [l.periodo]: l.valorCentavos });
    }
    return mapa;
  }

  substituirPrecos(produtoId: number, precos: Partial<Record<Periodo, number | null>>): void {
    this.db.delete(produtoPrecos).where(eq(produtoPrecos.produtoId, produtoId)).run();
    const novos = (Object.entries(precos) as [Periodo, number | null | undefined][])
      .filter((e): e is [Periodo, number] => typeof e[1] === 'number')
      .map(([periodo, valorCentavos]) => ({ produtoId, periodo, valorCentavos }));
    if (novos.length > 0) this.db.insert(produtoPrecos).values(novos).run();
  }

  // ---------- Unidades ----------

  contagemUnidades(ids: number[]): Map<number, ContagemUnidades> {
    const mapa = new Map<number, ContagemUnidades>();
    if (ids.length === 0) return mapa;
    const linhas = this.db
      .select({ produtoId: unidades.produtoId, estado: unidades.estado, n: count() })
      .from(unidades)
      .where(inArray(unidades.produtoId, ids))
      .groupBy(unidades.produtoId, unidades.estado)
      .all();
    for (const l of linhas) {
      const atual = mapa.get(l.produtoId) ?? { ativo: 0, manutencao: 0, baixa: 0 };
      atual[l.estado] = l.n;
      mapa.set(l.produtoId, atual);
    }
    return mapa;
  }

  unidadesSemPatrimonio(produtoId: number): number {
    return (
      this.db
        .select({ n: count() })
        .from(unidades)
        .where(and(eq(unidades.produtoId, produtoId), sql`${unidades.patrimonio} is null`))
        .get()?.n ?? 0
    );
  }

  private filtrosUnidades(produtoId: number, p: { estado?: ListarUnidadesParams['estado']; busca?: string }): SQL {
    const filtros: SQL[] = [eq(unidades.produtoId, produtoId)];
    if (p.estado) filtros.push(eq(unidades.estado, p.estado));
    if (p.busca) {
      const termo = p.busca.toLowerCase();
      filtros.push(
        or(comecaCom(sql`lower(${unidades.codigo})`, termo), contem(sql`lower(${unidades.patrimonio})`, termo))!,
      );
    }
    return and(...filtros)!;
  }

  /** Unidades do produto que batem com o filtro da tela (sem paginar). */
  unidadesDoFiltro(produtoId: number, p: { estado?: ListarUnidadesParams['estado']; busca?: string }): UnidadeRow[] {
    return this.db.select().from(unidades).where(this.filtrosUnidades(produtoId, p)).orderBy(asc(unidades.id)).all();
  }

  /** Unidades do produto entre os ids informados (ids de outro produto são ignorados). */
  unidadesPorIds(produtoId: number, ids: number[]): UnidadeRow[] {
    const achadas: UnidadeRow[] = [];
    // Em blocos, para respeitar o limite de variáveis de uma consulta.
    for (let i = 0; i < ids.length; i += 500) {
      achadas.push(
        ...this.db
          .select()
          .from(unidades)
          .where(and(eq(unidades.produtoId, produtoId), inArray(unidades.id, ids.slice(i, i + 500))))
          .all(),
      );
    }
    return achadas.sort((a, b) => a.id - b.id);
  }

  excluirUnidades(ids: number[]): void {
    for (let i = 0; i < ids.length; i += 500) this.db.delete(unidades).where(inArray(unidades.id, ids.slice(i, i + 500))).run();
  }

  listarUnidades(produtoId: number, p: ListarUnidadesParams): { linhas: UnidadeRow[]; total: number } {
    const onde = this.filtrosUnidades(produtoId, p);
    const linhas = this.db
      .select()
      .from(unidades)
      .where(onde)
      .orderBy(asc(unidades.id))
      .limit(p.porPagina)
      .offset((p.pagina - 1) * p.porPagina)
      .all();
    const total = this.db.select({ n: count() }).from(unidades).where(onde).get()?.n ?? 0;
    return { linhas, total };
  }

  unidadePorId(id: number): UnidadeRow | undefined {
    return this.db.select().from(unidades).where(eq(unidades.id, id)).get();
  }

  /** Patrimônios já usados, entre os informados (ignorando uma unidade, ao editar). */
  patrimoniosEmUso(valores: string[], ignorarUnidadeId?: number): string[] {
    if (valores.length === 0) return [];
    const filtros = [inArray(unidades.patrimonio, valores)];
    if (ignorarUnidadeId !== undefined) filtros.push(ne(unidades.id, ignorarUnidadeId));
    return this.db
      .select({ patrimonio: unidades.patrimonio })
      .from(unidades)
      .where(and(...filtros))
      .all()
      .map((l) => l.patrimonio!)
      .filter(Boolean);
  }

  inserirUnidades(linhas: (typeof unidades.$inferInsert)[]): UnidadeRow[] {
    return this.db.insert(unidades).values(linhas).returning().all();
  }

  atualizarUnidade(id: number, dados: Partial<typeof unidades.$inferInsert>): UnidadeRow | undefined {
    return this.db
      .update(unidades)
      .set({ ...dados, atualizadoEm: new Date().toISOString() })
      .where(eq(unidades.id, id))
      .returning()
      .get();
  }

  excluirUnidade(id: number): void {
    this.db.delete(unidades).where(eq(unidades.id, id)).run();
  }

  // ---------- Ajustes de estoque (por quantidade) ----------

  totaisAjustes(ids: number[]): Map<number, TotaisAjustes> {
    const mapa = new Map<number, TotaisAjustes>();
    if (ids.length === 0) return mapa;
    const linhas = this.db
      .select({ produtoId: estoqueAjustes.produtoId, tipo: estoqueAjustes.tipo, soma: sum(estoqueAjustes.quantidade) })
      .from(estoqueAjustes)
      .where(inArray(estoqueAjustes.produtoId, ids))
      .groupBy(estoqueAjustes.produtoId, estoqueAjustes.tipo)
      .all();
    const bruto = new Map<number, Record<string, number>>();
    for (const l of linhas) {
      bruto.set(l.produtoId, { ...bruto.get(l.produtoId), [l.tipo]: Number(l.soma ?? 0) });
    }
    for (const [id, t] of bruto) {
      mapa.set(id, {
        manutencaoAberta: Math.max(0, (t.manutencao ?? 0) - (t.ativo ?? 0)),
        baixas: t.baixa ?? 0,
      });
    }
    return mapa;
  }

  listarAjustes(produtoId: number, pagina: number, porPagina: number) {
    const linhas = this.db
      .select({ ajuste: estoqueAjustes, usuario: usuarios.nome })
      .from(estoqueAjustes)
      .innerJoin(usuarios, eq(usuarios.id, estoqueAjustes.criadoPor))
      .where(eq(estoqueAjustes.produtoId, produtoId))
      .orderBy(desc(estoqueAjustes.id))
      .limit(porPagina)
      .offset((pagina - 1) * porPagina)
      .all();
    const total =
      this.db.select({ n: count() }).from(estoqueAjustes).where(eq(estoqueAjustes.produtoId, produtoId)).get()?.n ?? 0;
    return { linhas, total };
  }

  inserirAjuste(dados: typeof estoqueAjustes.$inferInsert): AjusteRow {
    return this.db.insert(estoqueAjustes).values(dados).returning().get();
  }
}

import type { ListarClientesParams } from '@locagest/shared';
import { and, asc, count, desc, eq, inArray, ne, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { clienteContatos, clientes, type ClienteRow, type ContatoRow } from '../../db/schema';

const contem = (coluna: SQLWrapper, termo: string): SQL =>
  sql`${coluna} like ${`%${termo.replace(/[\\%_]/g, '\\$&')}%`} escape '\\'`;

export class ClientesRepositorio {
  constructor(private readonly db: Executor) {}

  /**
   * `termoNome` já vem sem acento e em minúsculas; `termoDocumento` é o texto sem pontuação em
   * maiúsculas (ou null quando o que foi digitado não parece um documento).
   */
  private filtros(p: ListarClientesParams, termoNome: string | null, termoDocumento: string | null): SQL | undefined {
    const filtros: SQL[] = [];
    if (p.situacao === 'ativos') filtros.push(eq(clientes.ativo, true));
    if (p.situacao === 'inativos') filtros.push(eq(clientes.ativo, false));
    if (p.tipo) filtros.push(eq(clientes.tipo, p.tipo));
    if (termoNome) {
      const alternativas = [contem(clientes.nomeBusca, termoNome)];
      if (termoDocumento) alternativas.push(contem(clientes.documento, termoDocumento));
      filtros.push(or(...alternativas)!);
    }
    return filtros.length ? and(...filtros) : undefined;
  }

  listar(p: ListarClientesParams, termoNome: string | null, termoDocumento: string | null) {
    const onde = this.filtros(p, termoNome, termoDocumento);
    const sentido = p.direcao === 'desc' ? desc : asc;
    const ordem = p.ordem === 'recentes' ? [desc(clientes.criadoEm), desc(clientes.id)] : [sentido(clientes.nomeBusca), asc(clientes.id)];
    const linhas = this.db
      .select()
      .from(clientes)
      .where(onde)
      .orderBy(...ordem)
      .limit(p.porPagina)
      .offset((p.pagina - 1) * p.porPagina)
      .all();
    const total = this.db.select({ n: count() }).from(clientes).where(onde).get()?.n ?? 0;
    return { linhas, total };
  }

  porId(id: number): ClienteRow | undefined {
    return this.db.select().from(clientes).where(eq(clientes.id, id)).get();
  }

  porDocumento(documento: string, ignorarId?: number): ClienteRow | undefined {
    const filtros = [eq(clientes.documento, documento)];
    if (ignorarId !== undefined) filtros.push(ne(clientes.id, ignorarId));
    return this.db.select().from(clientes).where(and(...filtros)).get();
  }

  inserir(dados: typeof clientes.$inferInsert): ClienteRow {
    return this.db.insert(clientes).values(dados).returning().get();
  }

  atualizar(id: number, dados: Partial<typeof clientes.$inferInsert>): ClienteRow | undefined {
    return this.db
      .update(clientes)
      .set({ ...dados, atualizadoEm: new Date().toISOString() })
      .where(eq(clientes.id, id))
      .returning()
      .get();
  }

  excluir(id: number): void {
    this.db.delete(clientes).where(eq(clientes.id, id)).run();
  }

  contatosDosClientes(ids: number[]): Map<number, ContatoRow[]> {
    const mapa = new Map<number, ContatoRow[]>();
    if (ids.length === 0) return mapa;
    const linhas = this.db
      .select()
      .from(clienteContatos)
      .where(inArray(clienteContatos.clienteId, ids))
      .orderBy(asc(clienteContatos.id))
      .all();
    for (const l of linhas) mapa.set(l.clienteId, [...(mapa.get(l.clienteId) ?? []), l]);
    return mapa;
  }

  substituirContatos(clienteId: number, contatos: Omit<typeof clienteContatos.$inferInsert, 'clienteId'>[]): void {
    this.db.delete(clienteContatos).where(eq(clienteContatos.clienteId, clienteId)).run();
    if (contatos.length > 0) {
      this.db.insert(clienteContatos).values(contatos.map((c) => ({ ...c, clienteId }))).run();
    }
  }
}

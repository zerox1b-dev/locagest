import { and, asc, count, eq, ne } from 'drizzle-orm';
import type { Db } from '../../db/conexao';
import { usuarios, type NovoUsuarioRow, type UsuarioRow } from '../../db/schema';

export class UsuariosRepositorio {
  constructor(private readonly db: Db) {}

  listar(): UsuarioRow[] {
    return this.db.select().from(usuarios).orderBy(asc(usuarios.nome)).all();
  }

  porId(id: number): UsuarioRow | undefined {
    return this.db.select().from(usuarios).where(eq(usuarios.id, id)).get();
  }

  porLogin(login: string): UsuarioRow | undefined {
    return this.db.select().from(usuarios).where(eq(usuarios.login, login)).get();
  }

  primeiroAdminAtivo(): UsuarioRow | undefined {
    return this.db
      .select()
      .from(usuarios)
      .where(and(eq(usuarios.perfil, 'admin'), eq(usuarios.ativo, true)))
      .orderBy(asc(usuarios.id))
      .get();
  }

  total(): number {
    return this.db.select({ n: count() }).from(usuarios).get()?.n ?? 0;
  }

  /** Administradores ativos, opcionalmente ignorando um usuário. */
  adminsAtivos(ignorarId?: number): number {
    const filtros = [eq(usuarios.perfil, 'admin'), eq(usuarios.ativo, true)];
    if (ignorarId !== undefined) filtros.push(ne(usuarios.id, ignorarId));
    return this.db.select({ n: count() }).from(usuarios).where(and(...filtros)).get()?.n ?? 0;
  }

  criar(dados: NovoUsuarioRow): UsuarioRow {
    return this.db.insert(usuarios).values(dados).returning().get();
  }

  atualizar(id: number, dados: Partial<NovoUsuarioRow>): UsuarioRow | undefined {
    return this.db
      .update(usuarios)
      .set({ ...dados, atualizadoEm: new Date().toISOString() })
      .where(eq(usuarios.id, id))
      .returning()
      .get();
  }
}

import type { ListarAuditoriaParams } from '@locagest/shared';
import { count, desc, eq } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { auditoria, usuarios } from '../../db/schema';

export class AuditoriaRepositorio {
  constructor(private readonly db: Executor) {}

  inserir(dados: typeof auditoria.$inferInsert): void {
    this.db.insert(auditoria).values(dados).run();
  }

  /** Do mais recente ao mais antigo, paginado. */
  listar(p: ListarAuditoriaParams) {
    const onde = p.entidade ? eq(auditoria.entidade, p.entidade) : undefined;
    const linhas = this.db
      .select({ registro: auditoria, usuario: usuarios.nome })
      .from(auditoria)
      .leftJoin(usuarios, eq(usuarios.id, auditoria.usuarioId))
      .where(onde)
      .orderBy(desc(auditoria.em), desc(auditoria.id))
      .limit(p.porPagina)
      .offset((p.pagina - 1) * p.porPagina)
      .all();
    const total = this.db.select({ n: count() }).from(auditoria).where(onde).get()?.n ?? 0;
    return { linhas, total };
  }
}

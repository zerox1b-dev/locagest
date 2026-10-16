import { normalizarBusca, type ListarAuditoriaParams } from '@locagest/shared';
import { and, count, desc, eq, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { auditoria, usuarios } from '../../db/schema';

const ACENTOS: [string, string][] = [
  ['á', 'a'], ['à', 'a'], ['â', 'a'], ['ã', 'a'], ['ä', 'a'],
  ['é', 'e'], ['è', 'e'], ['ê', 'e'],
  ['í', 'i'],
  ['ó', 'o'], ['ô', 'o'], ['õ', 'o'], ['ö', 'o'],
  ['ú', 'u'], ['ü', 'u'],
  ['ç', 'c'],
];

/** Minúsculas e sem acentos no próprio SQL (o lower() do SQLite só trata ASCII, então as letras acentuadas são trocadas antes). */
function semAcento(coluna: SQLWrapper): SQL {
  const minuscula = sql`lower(coalesce(${coluna}, ''))`;
  return [...ACENTOS, ...ACENTOS.map(([de, para]): [string, string] => [de.toUpperCase(), para])].reduce<SQL>((expr, [de, para]) => sql`replace(${expr}, ${de}, ${para})`, minuscula);
}

/** Escapa % e _ para a busca por trecho não tratar o texto digitado como curinga. */
const contem = (coluna: SQLWrapper, termo: string): SQL =>
  sql`${semAcento(coluna)} like ${`%${termo.replace(/[\\%_]/g, '\\$&')}%`} escape '\\'`;

export class AuditoriaRepositorio {
  constructor(private readonly db: Executor) {}

  inserir(dados: typeof auditoria.$inferInsert): void {
    this.db.insert(auditoria).values(dados).run();
  }

  /** Do mais recente ao mais antigo, paginado. */
  listar(p: ListarAuditoriaParams) {
    const filtros: SQL[] = [];
    if (p.entidade) filtros.push(eq(auditoria.entidade, p.entidade));
    const termo = p.busca ? normalizarBusca(p.busca) : '';
    if (termo) {
      filtros.push(sql`(${contem(auditoria.resumo, termo)} or ${contem(auditoria.acao, termo)} or ${contem(usuarios.nome, termo)})`);
    }
    const onde = filtros.length ? and(...filtros) : undefined;
    const linhas = this.db
      .select({ registro: auditoria, usuario: usuarios.nome })
      .from(auditoria)
      .leftJoin(usuarios, eq(usuarios.id, auditoria.usuarioId))
      .where(onde)
      .orderBy(desc(auditoria.em), desc(auditoria.id))
      .limit(p.porPagina)
      .offset((p.pagina - 1) * p.porPagina)
      .all();
    const total =
      this.db
        .select({ n: count() })
        .from(auditoria)
        .leftJoin(usuarios, eq(usuarios.id, auditoria.usuarioId))
        .where(onde)
        .get()?.n ?? 0;
    return { linhas, total };
  }
}

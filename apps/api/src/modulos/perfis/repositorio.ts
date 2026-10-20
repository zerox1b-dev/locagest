import { asc, count, eq, sql } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { perfilPermissoes, perfisAcesso, usuarios, type PerfilAcessoRow } from '../../db/schema';

export interface PerfilComPermissoes extends PerfilAcessoRow {
  permissoes: string[];
  usuarios: number;
}

export class PerfisRepositorio {
  constructor(private readonly db: Executor) {}

  private permissoesDoPerfil(id: number): string[] {
    return this.db
      .select({ permissao: perfilPermissoes.permissao })
      .from(perfilPermissoes)
      .where(eq(perfilPermissoes.perfilId, id))
      .all()
      .map((l) => l.permissao);
  }

  private contarUsuarios(id: number): number {
    return this.db.select({ n: count() }).from(usuarios).where(eq(usuarios.perfilAcessoId, id)).get()?.n ?? 0;
  }

  private completo(p: PerfilAcessoRow): PerfilComPermissoes {
    return { ...p, permissoes: this.permissoesDoPerfil(p.id), usuarios: this.contarUsuarios(p.id) };
  }

  listar(): PerfilComPermissoes[] {
    return this.db.select().from(perfisAcesso).orderBy(asc(perfisAcesso.nome)).all().map((p) => this.completo(p));
  }

  porId(id: number): PerfilComPermissoes | undefined {
    const p = this.db.select().from(perfisAcesso).where(eq(perfisAcesso.id, id)).get();
    return p ? this.completo(p) : undefined;
  }

  /** Existe outro perfil com este nome (sem diferenciar maiúsculas)? */
  nomeEmUso(nome: string, ignorarId?: number): boolean {
    const achado = this.db
      .select({ id: perfisAcesso.id })
      .from(perfisAcesso)
      .where(sql`lower(${perfisAcesso.nome}) = lower(${nome})`)
      .get();
    return achado !== undefined && achado.id !== ignorarId;
  }

  padrao(): PerfilAcessoRow | undefined {
    return this.db.select().from(perfisAcesso).where(eq(perfisAcesso.padrao, true)).get();
  }

  private gravarPermissoes(id: number, permissoes: readonly string[]): void {
    this.db.delete(perfilPermissoes).where(eq(perfilPermissoes.perfilId, id)).run();
    for (const permissao of permissoes) this.db.insert(perfilPermissoes).values({ perfilId: id, permissao }).run();
  }

  criar(dados: { nome: string; descricao: string | null }, permissoes: readonly string[], agora: string): PerfilComPermissoes {
    const criado = this.db
      .insert(perfisAcesso)
      .values({ nome: dados.nome, descricao: dados.descricao, padrao: false, criadoEm: agora, atualizadoEm: agora })
      .returning()
      .get();
    this.gravarPermissoes(criado.id, permissoes);
    return this.completo(criado);
  }

  atualizar(id: number, dados: { nome: string; descricao: string | null }, permissoes: readonly string[], agora: string): PerfilComPermissoes | undefined {
    const atualizado = this.db
      .update(perfisAcesso)
      .set({ nome: dados.nome, descricao: dados.descricao, atualizadoEm: agora })
      .where(eq(perfisAcesso.id, id))
      .returning()
      .get();
    if (!atualizado) return undefined;
    this.gravarPermissoes(id, permissoes);
    return this.completo(atualizado);
  }

  excluir(id: number): void {
    this.db.delete(perfisAcesso).where(eq(perfisAcesso.id, id)).run();
  }

  /** O perfil passa a ser o padrão dos novos usuários (e deixa de ser o outro). */
  definirPadrao(id: number, agora: string): void {
    this.db.update(perfisAcesso).set({ padrao: false }).where(eq(perfisAcesso.padrao, true)).run();
    this.db.update(perfisAcesso).set({ padrao: true, atualizadoEm: agora }).where(eq(perfisAcesso.id, id)).run();
  }
}

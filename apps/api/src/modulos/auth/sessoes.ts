import { createHash, randomBytes } from 'node:crypto';
import { eq, lt } from 'drizzle-orm';
import type { Db } from '../../db/conexao';
import { sessoes, usuarios, type UsuarioRow } from '../../db/schema';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Sessões ficam no banco: a API não guarda estado do usuário em memória. */
export class SessoesRepositorio {
  constructor(
    private readonly db: Db,
    private readonly duracaoMs: number,
  ) {}

  criar(usuarioId: number): { token: string; expiraEm: Date } {
    const token = randomBytes(32).toString('base64url');
    const agora = new Date();
    const expiraEm = new Date(agora.getTime() + this.duracaoMs);
    this.db
      .insert(sessoes)
      .values({
        id: hashToken(token),
        usuarioId,
        expiraEm: expiraEm.toISOString(),
        criadoEm: agora.toISOString(),
      })
      .run();
    return { token, expiraEm };
  }

  /** Usuário dono do token, se a sessão existe, não expirou e o usuário segue ativo. */
  usuarioDoToken(token: string): UsuarioRow | undefined {
    const linha = this.db
      .select({ usuario: usuarios, expiraEm: sessoes.expiraEm })
      .from(sessoes)
      .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
      .where(eq(sessoes.id, hashToken(token)))
      .get();
    if (!linha || linha.expiraEm <= new Date().toISOString() || !linha.usuario.ativo) return undefined;
    return linha.usuario;
  }

  encerrar(token: string): void {
    this.db.delete(sessoes).where(eq(sessoes.id, hashToken(token))).run();
  }

  encerrarTodasDoUsuario(usuarioId: number): void {
    this.db.delete(sessoes).where(eq(sessoes.usuarioId, usuarioId)).run();
  }

  limparExpiradas(): void {
    this.db.delete(sessoes).where(lt(sessoes.expiraEm, new Date().toISOString())).run();
  }
}

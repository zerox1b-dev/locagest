import { createHash, randomBytes } from 'node:crypto';
import { and, eq, lt, ne } from 'drizzle-orm';
import type { Db } from '../../db/conexao';
import { sessoes, usuarios, type UsuarioRow } from '../../db/schema';

/** Duração da sessão quando o usuário marca "Manter conectado". */
export const DURACAO_MANTER_CONECTADO_MS = 30 * 24 * 3_600_000;

const hashToken =(token: string) => createHash('sha256').update(token).digest('hex');

/** Sessões ficam no banco: a API não guarda estado do usuário em memória. */
export class SessoesRepositorio {
  constructor(
    private readonly db: Db,
    private readonly duracaoMs: number,
  ) {}

  criar(usuarioId: number, manterConectado = false): { token: string; expiraEm: Date } {
    const token = randomBytes(32).toString('base64url');
    const agora = new Date();
    const expiraEm = new Date(agora.getTime() + (manterConectado ? DURACAO_MANTER_CONECTADO_MS : this.duracaoMs));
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

  /** Encerra as sessões do usuário em outros navegadores e computadores, mantendo a do token informado. */
  encerrarOutrasDoUsuario(usuarioId: number, tokenAtual: string): void {
    this.db
      .delete(sessoes)
      .where(and(eq(sessoes.usuarioId, usuarioId), ne(sessoes.id, hashToken(tokenAtual))))
      .run();
  }

  limparExpiradas(): number {
    return this.db.delete(sessoes).where(lt(sessoes.expiraEm, new Date().toISOString())).run().changes;
  }
}

export interface AgendadorSessoes {
  limpar(): number;
  parar(): void;
}

export function iniciarLimpezaSessoesExpiradas(
  repo: SessoesRepositorio,
  opcoes: { intervaloMs?: number } = {},
): AgendadorSessoes {
  const limpar = () => repo.limparExpiradas();
  limpar();
  const temporizador = setInterval(limpar, opcoes.intervaloMs ?? 60 * 60_000);
  temporizador.unref();
  return { limpar, parar: () => clearInterval(temporizador) };
}

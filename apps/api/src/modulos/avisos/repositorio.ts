import { and, asc, count, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { avisosVencimento, clientes, contratos } from '../../db/schema';

/** Aviso que ainda vale: de contrato ativo, para o vencimento atual dele, e que não foi só "registrado". */
const visivel = and(
  eq(avisosVencimento.ignorado, false),
  eq(contratos.status, 'ativo'),
  eq(avisosVencimento.vencimentoConsiderado, contratos.vencimentoEm),
);

export class AvisosRepositorio {
  constructor(private readonly db: Executor) {}

  contratosAtivos(): { id: number; vencimentoEm: string }[] {
    return this.db.select({ id: contratos.id, vencimentoEm: contratos.vencimentoEm }).from(contratos).where(eq(contratos.status, 'ativo')).all();
  }

  /** Marcos que já têm registro para este vencimento (mostrados ou só registrados). */
  marcosRegistrados(contratoId: number, vencimento: string): Set<number> {
    return new Set(
      this.db
        .select({ marco: avisosVencimento.marcoDias })
        .from(avisosVencimento)
        .where(and(eq(avisosVencimento.contratoId, contratoId), eq(avisosVencimento.vencimentoConsiderado, vencimento)))
        .all()
        .map((l) => l.marco),
    );
  }

  /** Grava o marco; se outra execução já gravou, não faz nada (a chave única garante um por marco). */
  registrar(contratoId: number, marcoDias: number, vencimento: string, ignorado: boolean, agora: string): boolean {
    const r = this.db
      .insert(avisosVencimento)
      .values({ contratoId, marcoDias, vencimentoConsiderado: vencimento, ignorado, criadoEm: agora })
      .onConflictDoNothing()
      .run();
    return r.changes > 0;
  }

  /** Não lidos primeiro, depois os mais recentes; no mesmo instante, o vencimento mais próximo primeiro. */
  listar(limite: number) {
    return this.db
      .select({
        aviso: avisosVencimento,
        contratoNumero: contratos.numero,
        vencimentoEm: contratos.vencimentoEm,
        clienteId: clientes.id,
        clienteNome: clientes.nome,
      })
      .from(avisosVencimento)
      .innerJoin(contratos, eq(contratos.id, avisosVencimento.contratoId))
      .innerJoin(clientes, eq(clientes.id, contratos.clienteId))
      .where(visivel)
      .orderBy(desc(sql`(${avisosVencimento.lidoEm} is null)`), desc(avisosVencimento.criadoEm), asc(contratos.vencimentoEm), desc(avisosVencimento.id))
      .limit(limite)
      .all();
  }

  contarNaoLidos(): number {
    return (
      this.db
        .select({ n: count() })
        .from(avisosVencimento)
        .innerJoin(contratos, eq(contratos.id, avisosVencimento.contratoId))
        .where(and(visivel, isNull(avisosVencimento.lidoEm)))
        .get()?.n ?? 0
    );
  }

  existeVisivel(id: number): boolean {
    return (
      this.db
        .select({ id: avisosVencimento.id })
        .from(avisosVencimento)
        .innerJoin(contratos, eq(contratos.id, avisosVencimento.contratoId))
        .where(and(visivel, eq(avisosVencimento.id, id)))
        .get() !== undefined
    );
  }

  /** Só marca se ainda não estava lido (o primeiro a ler fica registrado). */
  marcarLido(id: number, usuarioId: number, agora: string): void {
    this.db
      .update(avisosVencimento)
      .set({ lidoEm: agora, lidoPor: usuarioId })
      .where(and(eq(avisosVencimento.id, id), isNull(avisosVencimento.lidoEm)))
      .run();
  }

  marcarTodosLidos(usuarioId: number, agora: string): number {
    const ids = this.db
      .select({ id: avisosVencimento.id })
      .from(avisosVencimento)
      .innerJoin(contratos, eq(contratos.id, avisosVencimento.contratoId))
      .where(and(visivel, isNull(avisosVencimento.lidoEm)))
      .all()
      .map((l) => l.id);
    for (const id of ids) this.marcarLido(id, usuarioId, agora);
    return ids.length;
  }
}

import { eq } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { sequencias } from '../../db/schema';

/**
 * Próximo número do ano (ORC-2026-0001, CTR-2026-0001), reiniciando a cada ano. O prefixo vem de Configurações;
 * cada prefixo tem a sua própria sequência, então trocar o prefixo recomeça em 0001 sem repetir números já usados.
 * Chamar dentro de uma transação, para duas pessoas não receberem o mesmo número.
 */
export function proximoNumero(db: Executor, prefixo: string, ano: number): string {
  const chave = `${prefixo}-${ano}`;
  const atual = db.select().from(sequencias).where(eq(sequencias.chave, chave)).get();
  const proximo = (atual?.ultimo ?? 0) + 1;
  if (atual) db.update(sequencias).set({ ultimo: proximo }).where(eq(sequencias.chave, chave)).run();
  else db.insert(sequencias).values({ chave, ultimo: proximo }).run();
  return `${chave}-${String(proximo).padStart(4, '0')}`;
}

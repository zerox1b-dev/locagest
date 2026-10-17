import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import * as schema from './schema';

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

/** Banco ou transação: os repositórios aceitam os dois, para rodar vários passos numa transação só. */
export type Executor = BaseSQLiteDatabase<'sync', Database.RunResult, typeof schema>;

export interface Conexao {
  db: Db;
  fechar(): void;
}

/**
 * Abre o SQLite em modo WAL (ou no modo tradicional `delete`, quando a pasta fica em rede: o WAL não funciona por rede).
 * Use ':memory:' nos testes.
 */
export function abrirBanco(caminho: string): Conexao {
  if (caminho !== ':memory:') mkdirSync(dirname(caminho), { recursive: true });
  const sqlite = new Database(caminho);
  sqlite.pragma(`journal_mode = ${process.env.SQLITE_JOURNAL_MODE === 'delete' ? 'DELETE' : 'WAL'}`);
  sqlite.pragma('busy_timeout = 5000');
  sqlite.pragma('foreign_keys = ON');
  return { db: drizzle(sqlite, { schema }), fechar: () => sqlite.close() };
}

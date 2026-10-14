import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { carregarArquivoEnv, carregarConfig } from '../config';
import { abrirBanco, type Db } from './conexao';

/** `MIGRATIONS_DIR` existe para o app empacotado (desktop), onde a pasta não fica ao lado do código-fonte. */
export const PASTA_MIGRATIONS = process.env.MIGRATIONS_DIR ?? fileURLToPath(new URL('../../drizzle', import.meta.url));

export function aplicarMigrations(db: Db): void {
  migrate(db, { migrationsFolder: PASTA_MIGRATIONS });
}

// Execução direta: `pnpm db:migrar`
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  carregarArquivoEnv();
  const config = carregarConfig();
  const { db, fechar } = abrirBanco(`${config.dataDir}/locagest.db`);
  aplicarMigrations(db);
  fechar();
  console.log('Migrations aplicadas.');
}

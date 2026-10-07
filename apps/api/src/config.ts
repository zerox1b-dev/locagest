import { existsSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** Pasta do app da API (`apps/api`). Caminhos relativos da configuração partem daqui, não de onde o comando foi executado. */
export const PASTA_DA_API = fileURLToPath(new URL('..', import.meta.url));

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  HOST: z.string().default('0.0.0.0'),
  DATA_DIR: z.string().default('./data'),
  SESSION_HOURS: z.coerce.number().positive().default(12),
  /** Tamanho máximo do contrato assinado anexado (PDF ou foto), em MB. */
  ANEXO_MAX_MB: z.coerce.number().positive().max(200).default(15),
});

export interface Config {
  port: number;
  host: string;
  /** Pasta única dos dados (banco SQLite e arquivos gerados). */
  dataDir: string;
  sessaoHoras: number;
  /** Limite, em bytes, do contrato assinado anexado. */
  anexoMaxBytes: number;
}

export function carregarConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const e = envSchema.parse(env);
  return {
    port: e.PORT,
    host: e.HOST,
    // Mesmo banco não importa de qual pasta o servidor seja iniciado: um caminho que
    // mudasse com a pasta atual criaria um banco novo e vazio, parecendo que "apagou tudo".
    dataDir: isAbsolute(e.DATA_DIR) ? resolve(e.DATA_DIR) : resolve(PASTA_DA_API, e.DATA_DIR),
    sessaoHoras: e.SESSION_HOURS,
    anexoMaxBytes: Math.floor(e.ANEXO_MAX_MB * 1024 * 1024),
  };
}

/** Carrega o .env da raiz do repositório (ou de `apps/api`), se existir. */
export function carregarArquivoEnv(): void {
  for (const caminho of [resolve(PASTA_DA_API, '../../.env'), resolve(PASTA_DA_API, '.env')]) {
    if (existsSync(caminho)) {
      process.loadEnvFile(caminho);
      return;
    }
  }
}

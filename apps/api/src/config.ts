import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  HOST: z.string().default('0.0.0.0'),
  DATA_DIR: z.string().default('./data'),
  SESSION_HOURS: z.coerce.number().positive().default(12),
});

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  sessaoHoras: number;
}

export function carregarConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const e = envSchema.parse(env);
  return {
    port: e.PORT,
    host: e.HOST,
    dataDir: resolve(e.DATA_DIR),
    sessaoHoras: e.SESSION_HOURS,
  };
}

/** Carrega o .env da raiz do repositório, se existir (Node 20.12+). */
export function carregarArquivoEnv(): void {
  for (const caminho of ['.env', '../../.env']) {
    const completo = resolve(caminho);
    if (existsSync(completo)) {
      process.loadEnvFile(completo);
      return;
    }
  }
}

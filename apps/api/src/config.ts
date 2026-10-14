import { existsSync, readFileSync } from 'node:fs';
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
  /** Pasta do front compilado; vazio = usa `apps/web/dist` se existir. */
  WEB_DIR: z.string().optional(),
  /** Versão exibida no sistema; o app desktop informa a do instalador. Vazio = versão do package.json da raiz. */
  APP_VERSION: z.string().optional(),
  /** Desktop "sem login": todo acesso entra como o administrador local. Só vale com HOST local (127.0.0.1). */
  SEM_LOGIN: z
    .enum(['0', '1', 'true', 'false'])
    .default('0')
    .transform((v) => v === '1' || v === 'true'),
});

const HOSTS_LOCAIS = new Set(['127.0.0.1', 'localhost', '::1']);

export interface Config {
  port: number;
  host: string;
  /** Pasta única dos dados (banco SQLite e arquivos gerados). */
  dataDir: string;
  sessaoHoras: number;
  /** Limite, em bytes, do contrato assinado anexado. */
  anexoMaxBytes: number;
  /** Front compilado servido pela API, ou indefinido (front roda à parte, no Vite). */
  pastaWeb?: string;
  /** Versão do sistema mostrada na tela. */
  versao: string;
  /** Sem tela de login: o acesso é do administrador local. Nunca aceito fora da própria máquina. */
  semLogin: boolean;
}

export function carregarConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const e = envSchema.parse(env);
  if (e.SEM_LOGIN && !HOSTS_LOCAIS.has(e.HOST)) {
    throw new Error('SEM_LOGIN só pode ser usado com HOST local (127.0.0.1): sem login, qualquer um da rede veria os dados.');
  }
  return {
    semLogin: e.SEM_LOGIN,
    port: e.PORT,
    host: e.HOST,
    // Mesmo banco não importa de qual pasta o servidor seja iniciado: um caminho que
    // mudasse com a pasta atual criaria um banco novo e vazio, parecendo que "apagou tudo".
    dataDir: isAbsolute(e.DATA_DIR) ? resolve(e.DATA_DIR) : resolve(PASTA_DA_API, e.DATA_DIR),
    sessaoHoras: e.SESSION_HOURS,
    anexoMaxBytes: Math.floor(e.ANEXO_MAX_MB * 1024 * 1024),
    pastaWeb: pastaDoFront(e.WEB_DIR),
    versao: e.APP_VERSION?.trim() || versaoDoPacote(),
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

function pastaDoFront(informada?: string): string | undefined {
  const pasta = informada
    ? isAbsolute(informada) ? resolve(informada) : resolve(PASTA_DA_API, informada)
    : resolve(PASTA_DA_API, '../web/dist');
  return existsSync(resolve(pasta, 'index.html')) ? pasta : undefined;
}

function versaoDoPacote(): string {
  try {
    const pacote = JSON.parse(readFileSync(resolve(PASTA_DA_API, '../../package.json'), 'utf8')) as { version?: string };
    return pacote.version ? `${pacote.version}-dev` : 'dev';
  } catch {
    return 'dev';
  }
}

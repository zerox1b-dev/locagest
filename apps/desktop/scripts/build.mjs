// Gera apps/desktop/dist: a API empacotada em um arquivo só, o processo principal do Electron,
// o front compilado (web) e as migrations. Módulos nativos e fontes ficam como dependências.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const raiz = resolve(aqui, '../..');
const dist = resolve(aqui, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// LOCAGEST_SEM_FRONT=1 (scripts/dev.mjs): a tela vem do Vite, então não compila o front.
if (!process.env.LOCAGEST_SEM_FRONT) {
  console.log('Compilando o front...');
  execSync('pnpm --filter @locagest/web build', { cwd: raiz, stdio: 'inherit' });
  cpSync(resolve(raiz, 'apps/web/dist'), resolve(dist, 'web'), { recursive: true });
} else {
  mkdirSync(resolve(dist, 'web'), { recursive: true });
}
cpSync(resolve(raiz, 'apps/api/drizzle'), resolve(dist, 'drizzle'), { recursive: true });

console.log('Empacotando a API...');
await build({
  entryPoints: [resolve(raiz, 'apps/api/src/main.ts')],
  outfile: resolve(dist, 'api.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['better-sqlite3', 'argon2', 'playwright-core', '@fontsource-variable/*'],
  // Pacotes CommonJS empacotados em ESM precisam de require.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});

cpSync(resolve(aqui, 'src/main.mjs'), resolve(dist, 'main.mjs'));
cpSync(resolve(aqui, 'src/senha-provisoria.mjs'), resolve(dist, 'senha-provisoria.mjs'));
// Ajustes locais (beta, pasta dos dados) e a trava de uso da pasta de dados.
cpSync(resolve(aqui, 'src/config-local.mjs'), resolve(dist, 'config-local.mjs'));
cpSync(resolve(aqui, 'src/conta-inicial.mjs'), resolve(dist, 'conta-inicial.mjs'));
cpSync(resolve(aqui, 'src/login-automatico.mjs'), resolve(dist, 'login-automatico.mjs'));
cpSync(resolve(aqui, 'src/dados'), resolve(dist, 'dados'), { recursive: true, filter: (origem) => !origem.endsWith('.test.mjs') });
// Tela da configuração inicial e ponte do primeiro acesso (os testes ficam de fora).
cpSync(resolve(aqui, 'src/licenca'), resolve(dist, 'licenca'), { recursive: true, filter: (origem) => !origem.endsWith('.test.mjs') && !origem.endsWith('licenca.mjs') });
// Atualização automática: controlador e chave pública que confere as versões publicadas.
cpSync(resolve(aqui, 'src/atualizacao'), resolve(dist, 'atualizacao'), { recursive: true, filter: (origem) => !origem.endsWith('.test.mjs') });
// Abertura animada (marca) mostrada enquanto o sistema carrega.
cpSync(resolve(aqui, 'src/abertura'), resolve(dist, 'abertura'), { recursive: true });
cpSync(resolve(aqui, 'build/icone.png'), resolve(dist, 'icone.png'));
console.log('Pronto: apps/desktop/dist');

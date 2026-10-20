// Roda o desktop em desenvolvimento: recompila API e front e abre o Electron sem empacotar.
// Os dados (banco, anexos, ajustes do app) ficam numa pasta no temp, nunca em %APPDATA%\LocaGest.
// `--zerar` apaga essa pasta antes de abrir (volta ao primeiro acesso); `--exigir-licenca` liga a ativação.
// `LOCAGEST_PASTA_APP` troca a pasta de teste.
import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const pasta = process.env.LOCAGEST_PASTA_APP ?? join(tmpdir(), 'locagest-dev');

if (args.includes('--zerar')) rmSync(pasta, { recursive: true, force: true });

const build = spawnSync(process.execPath, [join(raiz, 'scripts', 'build.mjs')], { cwd: raiz, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const electron = (await import('electron')).default;
console.log(`Dados de teste em ${pasta}`);
const app = spawn(electron, ['.', ...args.filter((a) => a !== '--zerar')], {
  cwd: raiz,
  stdio: 'inherit',
  env: { ...process.env, LOCAGEST_PASTA_APP: pasta },
});
app.on('exit', (codigo) => process.exit(codigo ?? 0));

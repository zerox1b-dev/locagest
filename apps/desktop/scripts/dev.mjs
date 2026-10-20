// Desktop em desenvolvimento, sem empacotar e sem rodar o comando de novo a cada mudança:
//  - a tela vem do servidor do Vite (salvou um arquivo do front, a janela atualiza sozinha);
//  - mexeu na API ou no Electron (apps/api/src, apps/desktop/src), o script recompila e reabre o app.
// Os dados ficam numa pasta no temp, nunca em %APPDATA%\LocaGest. `--zerar` apaga essa pasta antes
// (volta ao primeiro acesso); `--exigir-licenca` liga a ativação. `LOCAGEST_PASTA_APP` troca a pasta.
import { spawn, spawnSync } from 'node:child_process';
import { rmSync, watch } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const repo = join(raiz, '..', '..');
const args = process.argv.slice(2);
const pasta = process.env.LOCAGEST_PASTA_APP ?? join(tmpdir(), 'locagest-dev');
const PORTA_API = 3390;
const PORTA_VITE = 5180;

if (args.includes('--zerar')) rmSync(pasta, { recursive: true, force: true });

function compilar() {
  const r = spawnSync(process.execPath, [join(raiz, 'scripts', 'build.mjs')], { cwd: raiz, stdio: 'inherit', env: { ...process.env, LOCAGEST_SEM_FRONT: '1' } });
  return r.status === 0;
}
if (!compilar()) process.exit(1);

const vite = spawn('pnpm', ['--filter', '@locagest/web', 'exec', 'vite', '--host', '127.0.0.1', '--port', String(PORTA_VITE), '--strictPort'], {
  cwd: repo,
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, API_URL: `http://127.0.0.1:${PORTA_API}` },
});

const electron = (await import('electron')).default;
let app = null;
let encerrando = false;

function abrir() {
  console.log(`Dados de teste em ${pasta}`);
  app = spawn(electron, ['.', ...args.filter((a) => a !== '--zerar')], {
    cwd: raiz,
    stdio: 'inherit',
    env: { ...process.env, LOCAGEST_PASTA_APP: pasta, LOCAGEST_DEV_API_PORTA: String(PORTA_API), LOCAGEST_DEV_URL: `http://127.0.0.1:${PORTA_VITE}` },
  });
  const este = app;
  este.on('exit', () => {
    // Fechou a janela de verdade (não foi reinício): encerra tudo.
    if (app === este && !encerrando) sair();
  });
}

function sair() {
  encerrando = true;
  app?.kill();
  spawnSync('taskkill', ['/pid', String(vite.pid), '/t', '/f'], { stdio: 'ignore' });
  process.exit(0);
}
process.on('SIGINT', sair);

// Espera o Vite responder antes de abrir a janela.
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch(`http://127.0.0.1:${PORTA_VITE}`)).ok) break;
  } catch {
    // ainda subindo
  }
  await new Promise((r) => setTimeout(r, 200));
}
abrir();

let espera = null;
function recarregar(arquivo) {
  if (/\.test\.|node_modules|[\/]data[\/]/.test(arquivo ?? '')) return;
  clearTimeout(espera);
  espera = setTimeout(() => {
    console.log(`\nMudou ${arquivo}: recompilando e reabrindo...`);
    const antigo = app;
    app = null;
    antigo?.kill();
    if (compilar()) abrir();
    else console.log('Erro na compilação: corrija e salve de novo.');
  }, 400);
}
for (const pastaVigiada of [join(repo, 'apps', 'api', 'src'), join(raiz, 'src'), join(repo, 'packages', 'shared', 'src')]) {
  watch(pastaVigiada, { recursive: true }, (_e, arquivo) => recarregar(arquivo));
}

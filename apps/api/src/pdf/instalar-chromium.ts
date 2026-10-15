import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const LIMITE_DE_TEMPO_MS = 20 * 60_000;

/**
 * Baixa o Chromium do Playwright (o mesmo que `pnpm pdf:instalar`), sem o cliente precisar
 * abrir terminal. Usa o próprio Node que roda o sistema e a CLI do `playwright-core`.
 * Precisa de internet só nesta primeira vez (cerca de 150 MB).
 */
export function instalarChromiumDoPlaywright(): Promise<void> {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('playwright-core/package.json')), 'cli.js');

  return new Promise<void>((resolver, rejeitar) => {
    const filho = spawn(process.execPath, [cli, 'install', 'chromium'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      // No app desktop, `process.execPath` é o Electron: sem isto ele abriria outra janela do sistema em vez de rodar a CLI.
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    });

    let saida = '';
    const guardar = (pedaco: Buffer) => {
      saida = (saida + pedaco.toString()).slice(-4000);
    };
    filho.stdout.on('data', guardar);
    filho.stderr.on('data', guardar);

    const relogio = setTimeout(() => {
      filho.kill();
      rejeitar(new Error('A instalação do Chromium demorou demais e foi interrompida.'));
    }, LIMITE_DE_TEMPO_MS);

    filho.on('error', (e) => {
      clearTimeout(relogio);
      rejeitar(e);
    });
    filho.on('close', (codigo) => {
      clearTimeout(relogio);
      if (codigo === 0) return resolver();
      const fim = saida.trim().split('\n').filter(Boolean).slice(-2).join(' ');
      rejeitar(new Error(`A instalação do Chromium falhou (código ${codigo}). ${fim}`.trim()));
    });
  });
}

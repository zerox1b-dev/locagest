// Canal do instalador: `beta` (branch desenvolvimento) ou `estavel` (branch master).
// `LOCAGEST_CANAL=beta|estavel` força o canal (para testes locais). Em outra branch não há canal para publicar.
import { execSync } from 'node:child_process';

export function canalDoBuild(cwd) {
  const forcado = process.env.LOCAGEST_CANAL;
  if (forcado) {
    if (forcado !== 'beta' && forcado !== 'estavel') throw new Error('LOCAGEST_CANAL deve ser "beta" ou "estavel".');
    return forcado;
  }
  const branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd, encoding: 'utf8' }).trim();
  if (branch === 'desenvolvimento') return 'beta';
  if (branch === 'master') return 'estavel';
  throw new Error(`Branch "${branch}" não publica versões: use "desenvolvimento" (beta) ou "master" (estável).`);
}

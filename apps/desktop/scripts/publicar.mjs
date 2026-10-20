// Publica uma versão do desktop para a atualização automática.
//   pnpm --filter @locagest/desktop publicar              ensaio: gera o instalador e a assinatura, sem enviar nada
//   pnpm --filter @locagest/desktop publicar -- --enviar  também cria a Release no repositório público de downloads
//
// O canal vem da branch: `desenvolvimento` publica versão BETA (tag v1.0.0-beta.N, pré-lançamento, assinada com a chave beta);
// `master` publica a versão estável. Cada canal tem a sua chave de assinatura.
// `--pular-se-publicada`: ver abaixo.
// Precisa de: a chave privada do canal (apps/desktop/.chave-privada-atualizacao[-beta].txt, fora do git) e do `gh` logado numa conta com
// acesso ao repositório de downloads. A versão é a do instalador (0.1.<nº de commits>): commite tudo antes.
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assinarVarios, sha512DoArquivo } from '../src/atualizacao/assinatura.mjs';
import { repositorioDaPlataforma } from '../src/atualizacao/atualizador.mjs';
import { canalDoBuild } from './canal.mjs';
import { baseDaVersao, pacoteDaPlataforma } from './versao.mjs';

const aqui = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const release = resolve(aqui, 'release');
const enviar = process.argv.includes('--enviar');
const linux = process.platform === 'linux';
const REPOSITORIO_ATUALIZACOES = repositorioDaPlataforma(process.platform);
const repo = `${REPOSITORIO_ATUALIZACOES.owner}/${REPOSITORIO_ATUALIZACOES.repo}`;
const canal = canalDoBuild(aqui);
const beta = canal === 'beta';
const arquivoChave =
  process.env.LOCAGEST_CHAVE_ATUALIZACAO_ARQUIVO ?? resolve(aqui, beta ? '.chave-privada-atualizacao-beta.txt' : linux ? '.chave-privada-atualizacao-linux.txt' : '.chave-privada-atualizacao.txt');

if (!existsSync(arquivoChave)) {
  throw new Error(`Chave privada de assinatura do canal ${canal} não encontrada (${arquivoChave}). Sem ela não dá para publicar atualizações.`);
}
if (execSync('git status --porcelain', { cwd: aqui, encoding: 'utf8' }).trim() !== '') {
  throw new Error('Há alterações não commitadas. Commite antes de publicar, para o instalador sair do que está no repositório.');
}

// --pular-se-publicada (usado pelo workflow ao fazer merge na master): a estável cuja versão já tem Release não é republicada, nem é erro.
if (enviar && !beta && process.argv.includes('--pular-se-publicada')) {
  const base = baseDaVersao(pacoteDaPlataforma(JSON.parse(readFileSync(resolve(aqui, 'package.json'), 'utf8')), process.platform));
  try {
    execFileSync('gh', ['release', 'view', `v${base}`, '--repo', repo], { stdio: 'ignore' });
    console.log(`A versão v${base} já está publicada em ${repo}: nada a fazer (suba a versão no package.json para lançar outra).`);
    process.exit(0);
  } catch {
    // ainda não publicada: segue
  }
}

// Publicar de verdade exige consultar as releases para numerar a beta (sem isso o número poderia repetir).
execSync('node scripts/empacotar.mjs', { cwd: aqui, stdio: 'inherit', env: { ...process.env, ...(enviar ? { LOCAGEST_EXIGE_CONSULTA: '1' } : {}) } });

// O electron-builder nomeia o arquivo pelo canal e pelo sistema: latest.yml / beta.yml (Windows), latest-linux.yml / beta-linux.yml (Linux).
const arquivoCanal = `${beta ? 'beta' : 'latest'}${linux ? '-linux' : ''}.yml`;
const latest = readFileSync(resolve(release, arquivoCanal), 'utf8');
const versao = /^version:\s*(\S+)/m.exec(latest)?.[1];
if (!versao) throw new Error(`Não achei a versão no ${arquivoCanal}.`);
const instalador = resolve(release, linux ? `LocaGest-${versao}.AppImage` : `LocaGest-Setup-${versao}.exe`);
if (!existsSync(instalador)) throw new Error(`Instalador não encontrado: ${instalador}`);

// No Linux saem dois instaladores (AppImage e .deb), os dois assinados no mesmo assinatura.json.
const instaladores = linux ? [instalador, resolve(release, `LocaGest-${versao}.deb`)] : [instalador];
for (const arquivo of instaladores) if (!existsSync(arquivo)) throw new Error(`Instalador não encontrado: ${arquivo}`);
const hashes = await Promise.all(instaladores.map((arquivo) => sha512DoArquivo(arquivo)));
const caminhoAssinatura = resolve(release, 'assinatura.json');
writeFileSync(caminhoAssinatura, JSON.stringify(assinarVarios(versao, hashes, readFileSync(arquivoChave, 'utf8')), null, 2));
console.log(`Versão ${versao} assinada (${caminhoAssinatura}).`);

if (!enviar) {
  console.log('Ensaio: nada foi enviado. Para publicar, rode de novo com --enviar.');
  process.exit(0);
}

const tag = `v${versao}`;
try {
  execFileSync('gh', ['release', 'view', tag, '--repo', repo], { stdio: 'ignore' });
  throw new Error(`A versão ${tag} já foi publicada em ${repo}.`);
} catch (erro) {
  if (erro instanceof Error && erro.message.startsWith('A versão')) throw erro;
}

execFileSync(
  'gh',
  [
    'release', 'create', tag,
    ...instaladores,
    ...(linux ? [] : [`${instalador}.blockmap`]),
    resolve(release, arquivoCanal),
    caminhoAssinatura,
    '--repo', repo,
    '--title', (beta ? `Beta ${versao}` : `LocaGest ${versao}`) + (linux ? ' (Linux)' : ''),
    '--notes-file', resolve(aqui, 'build/novidades.txt'),
    beta ? '--prerelease' : '--latest',
  ],
  { stdio: 'inherit' },
);
console.log(`Publicado: https://github.com/${repo}/releases/tag/${tag}`);

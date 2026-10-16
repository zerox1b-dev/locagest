// Publica uma versão do desktop para a atualização automática.
//   pnpm --filter @locagest/desktop publicar              ensaio: gera o instalador e a assinatura, sem enviar nada
//   pnpm --filter @locagest/desktop publicar -- --enviar  também cria a Release no repositório público de downloads
//
// Precisa de: a chave privada (apps/desktop/.chave-privada-atualizacao.txt, fora do git) e do `gh` logado numa conta com
// acesso ao repositório de downloads. A versão é a do instalador (0.1.<nº de commits>): commite tudo antes.
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assinar, sha512DoArquivo } from '../src/atualizacao/assinatura.mjs';
import { REPOSITORIO_ATUALIZACOES } from '../src/atualizacao/atualizador.mjs';

const aqui = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const release = resolve(aqui, 'release');
const enviar = process.argv.includes('--enviar');
const repo = `${REPOSITORIO_ATUALIZACOES.owner}/${REPOSITORIO_ATUALIZACOES.repo}`;
const arquivoChave = process.env.LOCAGEST_CHAVE_ATUALIZACAO_ARQUIVO ?? resolve(aqui, '.chave-privada-atualizacao.txt');

if (!existsSync(arquivoChave)) {
  throw new Error(`Chave privada de assinatura não encontrada (${arquivoChave}). Sem ela não dá para publicar atualizações.`);
}
if (execSync('git status --porcelain', { cwd: aqui, encoding: 'utf8' }).trim() !== '') {
  throw new Error('Há alterações não commitadas: a versão do instalador vem da contagem de commits. Commite e rode de novo.');
}

execSync('node scripts/empacotar.mjs', { cwd: aqui, stdio: 'inherit' });

const latest = readFileSync(resolve(release, 'latest.yml'), 'utf8');
const versao = /^version:\s*(\S+)/m.exec(latest)?.[1];
if (!versao) throw new Error('Não achei a versão no latest.yml.');
const instalador = resolve(release, `LocaGest-Setup-${versao}.exe`);
if (!existsSync(instalador)) throw new Error(`Instalador não encontrado: ${instalador}`);

const sha512 = await sha512DoArquivo(instalador);
const caminhoAssinatura = resolve(release, 'assinatura.json');
writeFileSync(caminhoAssinatura, JSON.stringify(assinar(versao, sha512, readFileSync(arquivoChave, 'utf8')), null, 2));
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
    instalador,
    `${instalador}.blockmap`,
    resolve(release, 'latest.yml'),
    caminhoAssinatura,
    '--repo', repo,
    '--title', `LocaGest ${versao}`,
    '--notes-file', resolve(aqui, 'build/novidades.txt'),
    '--latest',
  ],
  { stdio: 'inherit' },
);
console.log(`Publicado: https://github.com/${repo}/releases/tag/${tag}`);

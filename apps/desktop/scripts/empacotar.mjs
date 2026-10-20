// Gera o instalador do sistema em que roda: Windows (apps/desktop/release/LocaGest-Setup-<versão>.exe) ou Linux
// (apps/desktop/release/LocaGest-<versão>.AppImage e .deb). Cada um é um aplicativo à parte, com o seu repositório de downloads.
// Monta uma pasta de preparo só com o necessário (código empacotado + módulos nativos instalados
// de forma plana com npm), porque o electron-builder não lida bem com o node_modules do pnpm.
import { build } from 'electron-builder';
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { repositorioDaPlataforma } from '../src/atualizacao/atualizador.mjs';
import { canalDoBuild } from './canal.mjs';
import { pacoteDaPlataforma, resolverVersao } from './versao.mjs';

const aqui = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const preparo = resolve(aqui, 'preparo');
const release = resolve(aqui, 'release');
const linux = process.platform === 'linux';
const REPOSITORIO_ATUALIZACOES = repositorioDaPlataforma(process.platform);
const pkg = JSON.parse(readFileSync(resolve(aqui, 'package.json'), 'utf8'));

// Versão no padrão semântico: a base (1.0.0) vem do package.json; na branch desenvolvimento sai como beta (1.0.0-beta.N, com N
// contado pelas betas já publicadas) e na master como a versão final (1.0.0). Ver scripts/versao.mjs.
const canal = canalDoBuild(aqui);
const { versao, consultou } = resolverVersao({ pacote: pacoteDaPlataforma(pkg, process.platform), canal, repo: `${REPOSITORIO_ATUALIZACOES.owner}/${REPOSITORIO_ATUALIZACOES.repo}` });
console.log(`Versão do instalador: ${versao} (canal ${canal})`);
if (process.env.LOCAGEST_EXIGE_CONSULTA === '1' && !consultou) throw new Error('Não foi possível consultar as releases para numerar a beta.');

execSync('node scripts/build.mjs', { cwd: aqui, stdio: 'inherit' });

rmSync(preparo, { recursive: true, force: true });
rmSync(release, { recursive: true, force: true });
mkdirSync(preparo, { recursive: true });
cpSync(resolve(aqui, 'dist'), resolve(preparo, 'dist'), { recursive: true });
cpSync(resolve(aqui, 'build'), resolve(preparo, 'build'), { recursive: true });

// O termo de licença (build/licenca.txt) vira RTF com acentos escapados: é o formato que a tela do
// instalador mostra sem erro de acentuação.
const termo = readFileSync(resolve(aqui, 'build/licenca.txt'), 'utf8');
const rtf = [...termo.replace(/\r\n/g, '\n')]
  .map((c) => {
    const BARRA = String.fromCharCode(92);
    if (c === '\n') return `${BARRA}par\n`;
    if (c === BARRA || c === '{' || c === '}') return BARRA + c;
    const cod = c.codePointAt(0);
    return cod > 126 ? `${BARRA}u${cod}?` : c;
  })
  .join('');
const B = String.fromCharCode(92);
writeFileSync(
  resolve(preparo, 'build/licenca.rtf'),
  `{${B}rtf1${B}ansi${B}ansicpg1252${B}deff0{${B}fonttbl{${B}f0${B}fswiss Arial;}}${B}f0${B}fs20 ${rtf}}`,
);
// Novidades da versão (build/novidades.txt): o instalador mostra na tela de atualização. Vira uma constante do NSIS.
const DOLAR = String.fromCharCode(36);
const BARRA_INV = String.fromCharCode(92);
const QUEBRA_NSIS = `${DOLAR}${BARRA_INV}r${DOLAR}${BARRA_INV}n`;
const CR = String.fromCharCode(13);
const LF = String.fromCharCode(10);
const novidades = readFileSync(resolve(aqui, 'build/novidades.txt'), 'utf8').split(CR + LF).join(LF).trim();
if (novidades.length > 900) throw new Error('build/novidades.txt passou de 900 caracteres: resuma (limite do texto do instalador).');
const novidadesNsis = novidades
  .split(DOLAR).join(DOLAR + DOLAR)
  .split('"').join(DOLAR + BARRA_INV + '"')
  .split(LF).join(QUEBRA_NSIS);
// O BOM no começo faz o NSIS ler o arquivo como UTF-8 (acentos).
// A constante vai para o começo da cópia do script do instalador em preparo (o original em build/ não muda).
const scriptInstalador = readFileSync(resolve(aqui, 'build/instalador.nsh'), 'utf8').replace('﻿', '');
writeFileSync(resolve(preparo, 'build/instalador.nsh'), '﻿!define NOVIDADES "' + novidadesNsis + '"' + LF + scriptInstalador);
writeFileSync(
  resolve(preparo, 'package.json'),
  JSON.stringify(
    {
      name: 'locagest',
      productName: 'LocaGest',
    copyright: 'Copyright (c) NIDUS SOLUÇÕES DIGITAIS LTDA. Todos os direitos reservados.',
      version: versao,
      description: pkg.description,
      author: 'NIDUS SOLUÇÕES DIGITAIS LTDA',
      homepage: `https://github.com/${REPOSITORIO_ATUALIZACOES.owner}/${REPOSITORIO_ATUALIZACOES.repo}`, // o .deb exige
      main: 'dist/main.mjs',
      type: 'module',
      dependencies: pkg.dependencies,
    },
    null,
    2,
  ),
);

console.log('Instalando dependências do aplicativo...');
execSync('npm install --omit=dev --no-audit --no-fund', { cwd: preparo, stdio: 'inherit' });

console.log('Gerando o instalador...');
await build({
  projectDir: preparo,
  publish: 'never',
  config: {
    appId: 'br.com.locagest.desktop',
    productName: 'LocaGest',
    copyright: 'Copyright (c) NIDUS SOLUÇÕES DIGITAIS LTDA. Todos os direitos reservados.',
    electronVersion: pkg.devDependencies.electron.replace(/^[^\d]*/, ''),
    directories: { output: release, buildResources: resolve(preparo, 'build') },
    // Só o alvo do sistema em que se roda: os módulos nativos instalados em preparo são deste sistema.
    ...(linux
      ? { linux: { icon: 'icone.png', target: [{ target: 'AppImage', arch: ['x64'] }, { target: 'deb', arch: ['x64'] }], category: 'Office', maintainer: 'NIDUS SOLUÇÕES DIGITAIS LTDA <contato@zerox1b.dev>', executableName: 'locagest', artifactName: 'LocaGest-${version}.${ext}' } }
      : { win: { icon: 'icone.png', target: [{ target: 'nsis', arch: ['x64'] }] } }),
    files: ['dist/**', 'node_modules/**', 'package.json', '!**/*.map'],
    // Gera o latest.yml (e o app-update.yml) da atualização automática; o envio é feito por scripts/publicar.mjs.
    publish: [{ provider: 'github', ...REPOSITORIO_ATUALIZACOES, channel: canal === 'beta' ? 'beta' : 'latest' }],
    releaseInfo: { releaseNotes: novidades },
    npmRebuild: false, // argon2 e better-sqlite3 usam N-API: os binários prontos servem no Electron
    nsis: {
      oneClick: false,
      allowToChangeInstallationDirectory: true,
      license: resolve(preparo, 'build/licenca.rtf'),
      language: '1046',
      include: resolve(preparo, 'build/instalador.nsh'),
      perMachine: false,
      // Desinstalar apaga também %APPDATA%\LocaGest (cadastros e banco). Atualizar por cima não apaga nada.
      deleteAppDataOnUninstall: true,
      artifactName: 'LocaGest-Setup-${version}.exe',
    },
  },
});
console.log('Pronto: apps/desktop/release');

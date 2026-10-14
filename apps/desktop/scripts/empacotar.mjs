// Gera o instalador do Windows (apps/desktop/release/LocaGest-Setup-<versão>.exe).
// Monta uma pasta de preparo só com o necessário (código empacotado + módulos nativos instalados
// de forma plana com npm), porque o electron-builder não lida bem com o node_modules do pnpm.
import { build } from 'electron-builder';
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const preparo = resolve(aqui, 'preparo');
const release = resolve(aqui, 'release');
const pkg = JSON.parse(readFileSync(resolve(aqui, 'package.json'), 'utf8'));

// Cada alteração commitada é uma nova versão: maior.menor vêm do package.json (0.1) e o último número é a
// quantidade de commits. Assim o instalador sempre sobe de número e o Windows trata como atualização.
const compilacao = execSync('git rev-list --count HEAD', { cwd: aqui, encoding: 'utf8' }).trim();
const versao = `${pkg.version.split('.').slice(0, 2).join('.')}.${compilacao}`;
console.log(`Versão do instalador: ${versao}`);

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
    win: { icon: 'icone.png', target: [{ target: 'nsis', arch: ['x64'] }] },
    files: ['dist/**', 'node_modules/**', 'package.json', '!**/*.map'],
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

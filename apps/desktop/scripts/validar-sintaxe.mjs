import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
const diretorios = ['src', 'scripts'];
const arquivos = [];

function procurar(pasta) {
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) procurar(caminho);
    else if (/\.(?:m?js|cjs)$/.test(nome)) arquivos.push(caminho);
  }
}

for (const diretorio of diretorios) procurar(join(process.cwd(), diretorio));

const falhas = [];
for (const arquivo of arquivos) {
  const resultado = spawnSync(process.execPath, ['--check', arquivo], { encoding: 'utf8' });
  if (resultado.status !== 0) {
    falhas.push(`${relative(process.cwd(), arquivo)}:\n${resultado.stderr || resultado.stdout}`);
  }
}

if (falhas.length) {
  throw new Error(`Falha na validação de sintaxe:\n${falhas.join('\n')}`);
}

console.log(`Sintaxe válida em ${arquivos.length} arquivos JavaScript do desktop.`);

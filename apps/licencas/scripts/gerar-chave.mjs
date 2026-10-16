// Emite uma chave de licença nova e grava no D1.
//   node scripts/gerar-chave.mjs --cliente "Nome do cliente" [--maquinas 5] [--local]
// A chave só aparece aqui, uma vez: no banco fica apenas o hash.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const args = process.argv.slice(2);
const valor = (nome) => {
  const i = args.indexOf(`--${nome}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const cliente = valor('cliente');
const maquinas = Number(valor('maquinas') ?? 5);
if (!cliente || !Number.isInteger(maquinas) || maquinas < 1) {
  console.error('Uso: node scripts/gerar-chave.mjs --cliente "Nome do cliente" [--maquinas 5] [--local]');
  process.exit(1);
}

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const letras = Array.from(randomBytes(12), (b) => ALFABETO[b & 31]).join('');
const chave = `${letras.slice(0, 4)}-${letras.slice(4, 8)}-${letras.slice(8)}`;
const hash = createHash('sha256').update(letras).digest('hex');
const texto = (t) => `'${t.replaceAll("'", "''")}'`;
const sql = `INSERT INTO licencas (id, chave_hash, cliente, max_maquinas, criada_em) VALUES (${texto(randomUUID())}, ${texto(hash)}, ${texto(cliente)}, ${maquinas}, ${texto(new Date().toISOString())})`;

// O SQL vai por arquivo para não depender de aspas do terminal.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const pasta = mkdtempSync(join(tmpdir(), 'licenca-'));
const arquivo = join(pasta, 'nova-licenca.sql');
writeFileSync(arquivo, sql);

execFileSync('npx', ['wrangler', 'd1', 'execute', 'locagest-licencas', args.includes('--local') ? '--local' : '--remote', '--file', arquivo], {
  stdio: 'inherit',
  shell: true,
});
console.log(`\nCliente: ${cliente}\nComputadores: ${maquinas}\nChave:   ${chave}\n`);

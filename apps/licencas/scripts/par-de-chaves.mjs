// Gera o par de chaves Ed25519 das licenças.
//  - A chave PRIVADA fica só no Worker (segredo) e num lugar seguro seu. Nunca vai para o git.
//  - A chave PÚBLICA vai embutida no aplicativo (apps/desktop/src/licenca/chave-publica.mjs).
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const destino = process.argv[2] ?? '.chave-privada.txt';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
writeFileSync(destino, privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), { flag: 'wx' });
console.log(`Chave privada gravada em ${destino} (não commitar). Envie ao Worker com:`);
console.log(`  type ${destino} | npx wrangler secret put CHAVE_PRIVADA`);
console.log('');
console.log('Chave pública (colar em apps/desktop/src/licenca/chave-publica.mjs):');
console.log(publicKey.export({ type: 'spki', format: 'der' }).toString('base64'));

// Gera o par de chaves Ed25519 que assina as atualizações do aplicativo desktop.
//  - A chave PRIVADA fica só no computador de quem publica (apps/desktop/.chave-privada-atualizacao.txt) e num lugar
//    seguro seu. Nunca vai para o git. Sem ela não dá para publicar atualizações; se for perdida, é preciso gerar outra
//    e entregar um instalador novo (os apps instalados só aceitam atualizações assinadas pela chave embutida neles).
//  - A chave PÚBLICA vai embutida no aplicativo (apps/desktop/src/atualizacao/chave-publica.mjs).
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// --beta gera o par do canal de desenvolvimento (versões beta), separado do par das versões estáveis.
const beta = process.argv.includes('--beta');
const destino = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? resolve(aqui, beta ? '.chave-privada-atualizacao-beta.txt' : '.chave-privada-atualizacao.txt');
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
writeFileSync(destino, privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), { flag: 'wx' });
console.log(`Chave privada gravada em ${destino} (não commitar).`);
console.log('');
console.log('Chave pública (colar em apps/desktop/src/atualizacao/chave-publica.mjs, constante ' + (beta ? 'CHAVE_PUBLICA_BETA_BASE64' : 'CHAVE_PUBLICA_ATUALIZACAO_BASE64') + '):');
console.log(publicKey.export({ type: 'spki', format: 'der' }).toString('base64'));

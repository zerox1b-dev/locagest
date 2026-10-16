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
const destino = process.argv[2] ?? resolve(aqui, '.chave-privada-atualizacao.txt');
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
writeFileSync(destino, privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), { flag: 'wx' });
console.log(`Chave privada gravada em ${destino} (não commitar).`);
console.log('');
console.log('Chave pública (colar em apps/desktop/src/atualizacao/chave-publica.mjs):');
console.log(publicKey.export({ type: 'spki', format: 'der' }).toString('base64'));

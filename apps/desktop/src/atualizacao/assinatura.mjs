// Assinatura das atualizações: cada versão publicada leva um `assinatura.json` com a versão e o SHA-512 do instalador,
// assinados (Ed25519) com a chave de quem publica. O app só instala o que bater com a chave pública embutida nele,
// então quem apenas tiver acesso ao repositório de downloads não consegue entregar um programa adulterado.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { createReadStream } from 'node:fs';

/** Texto que é assinado: amarra o instalador (hash) à versão, para não valer reaproveitar uma assinatura antiga. */
export function mensagemAssinada(versao, sha512Base64) {
  return Buffer.from(`locagest-atualizacao\n${versao}\n${sha512Base64}`, 'utf8');
}

/** SHA-512 do arquivo, em base64 (o mesmo formato do latest.yml). */
export function sha512DoArquivo(caminho) {
  return new Promise((resolver, rejeitar) => {
    const hash = createHash('sha512');
    createReadStream(caminho)
      .on('error', rejeitar)
      .on('data', (parte) => hash.update(parte))
      .on('end', () => resolver(hash.digest('base64')));
  });
}

/** Usado por quem publica: gera o conteúdo do assinatura.json. `chavePrivadaBase64` é PKCS8 DER em base64. */
export function assinar(versao, sha512Base64, chavePrivadaBase64) {
  const chave = createPrivateKey({ key: Buffer.from(chavePrivadaBase64.trim(), 'base64'), format: 'der', type: 'pkcs8' });
  const assinatura = sign(null, mensagemAssinada(versao, sha512Base64), chave).toString('base64');
  return { versao, sha512: sha512Base64, assinatura };
}

/**
 * Versão com mais de um instalador (Linux: AppImage e .deb). O primeiro vai nos campos de sempre, para os apps antigos continuarem
 * lendo; os demais ficam em `outros`, cada um com o seu SHA-512 e a sua assinatura da mesma versão.
 */
export function assinarVarios(versao, sha512Base64Lista, chavePrivadaBase64) {
  const [primeiro, ...resto] = sha512Base64Lista.map((sha) => assinar(versao, sha, chavePrivadaBase64));
  return resto.length === 0 ? primeiro : { ...primeiro, outros: resto.map(({ sha512, assinatura }) => ({ sha512, assinatura })) };
}

/**
 * Confere se o assinatura.json vale para a versão e o instalador baixados.
 * Devolve `null` se estiver tudo certo, ou o motivo da recusa.
 */
export function motivoDaRecusa(dados, { versao, sha512, chavePublicaBase64 }) {
  if (!dados || typeof dados !== 'object') return 'assinatura ausente';
  if (typeof dados.versao !== 'string' || typeof dados.sha512 !== 'string' || typeof dados.assinatura !== 'string') return 'assinatura malformada';
  if (dados.versao !== versao) return 'a assinatura é de outra versão';
  const outros = Array.isArray(dados.outros) ? dados.outros : [];
  const alvo = [dados, ...outros].find((d) => d && typeof d.sha512 === 'string' && typeof d.assinatura === 'string' && d.sha512 === sha512);
  if (!alvo) return 'o instalador baixado não é o que foi assinado';
  try {
    const chave = createPublicKey({ key: Buffer.from(chavePublicaBase64, 'base64'), format: 'der', type: 'spki' });
    const ok = verify(null, mensagemAssinada(dados.versao, alvo.sha512), chave, Buffer.from(alvo.assinatura, 'base64'));
    return ok ? null : 'assinatura inválida';
  } catch {
    return 'assinatura inválida';
  }
}

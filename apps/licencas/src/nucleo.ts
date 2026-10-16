// Regras puras da licença (chave e token), sem acesso a banco, para poderem ser testadas à parte.

/** Sem I, O, 0 e 1, que se confundem ao digitar. 32 símbolos = 5 bits cada. */
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const TAMANHO_CHAVE = 12;

/** Gera uma chave aleatória no formato XXXX-XXXX-XXXX (60 bits de aleatoriedade). */
export function gerarChave(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TAMANHO_CHAVE));
  const letras = Array.from(bytes, (b) => ALFABETO[b & 31]).join('');
  return `${letras.slice(0, 4)}-${letras.slice(4, 8)}-${letras.slice(8, 12)}`;
}

/** Aceita minúsculas, espaços e hífens; devolve só os 12 símbolos ou `null` se a chave não for válida. */
export function normalizarChave(entrada: string): string | null {
  const limpa = entrada.toUpperCase().replace(/[\s-]/g, '');
  if (limpa.length !== TAMANHO_CHAVE) return null;
  for (const c of limpa) if (!ALFABETO.includes(c)) return null;
  return limpa;
}

export async function hashDaChave(chaveNormalizada: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(chaveNormalizada));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface DadosDoToken {
  v: 1;
  /** Id da licença (não é a chave). */
  lic: string;
  /** Hash do identificador do computador. */
  maq: string;
  nome: string;
  /** Data da ativação (ISO 8601). */
  em: string;
}

function paraBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Token = base64url(JSON) + '.' + base64url(assinatura Ed25519 do primeiro trecho). */
export async function assinarToken(dados: DadosDoToken, chavePrivadaPkcs8Base64: string): Promise<string> {
  const chave = await crypto.subtle.importKey('pkcs8', deBase64(chavePrivadaPkcs8Base64), { name: 'Ed25519' }, false, ['sign']);
  const carga = paraBase64Url(new TextEncoder().encode(JSON.stringify(dados)));
  const assinatura = await crypto.subtle.sign('Ed25519', chave, new TextEncoder().encode(carga));
  return `${carga}.${paraBase64Url(new Uint8Array(assinatura))}`;
}

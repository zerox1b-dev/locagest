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

function deBase64Url(b64u: string): Uint8Array {
  return deBase64(b64u.replace(/-/g, '+').replace(/_/g, '/'));
}

/** Confere a assinatura do token com a chave pública e devolve os dados, ou `null` se não for autêntico. */
export async function verificarToken(token: string, chavePublicaSpkiBase64: string): Promise<DadosDoToken | null> {
  try {
    const partes = token.split('.');
    if (partes.length !== 2) return null;
    const [carga, assinatura] = partes as [string, string];
    const chave = await crypto.subtle.importKey('spki', deBase64(chavePublicaSpkiBase64), { name: 'Ed25519' }, false, ['verify']);
    const ok = await crypto.subtle.verify('Ed25519', chave, deBase64Url(assinatura), new TextEncoder().encode(carga));
    if (!ok) return null;
    const dados = JSON.parse(new TextDecoder().decode(deBase64Url(carga))) as DadosDoToken;
    return dados.v === 1 && typeof dados.lic === 'string' && typeof dados.maq === 'string' ? dados : null;
  } catch {
    return null;
  }
}

/** Formato de e-mail aceito (a prova de que é do usuário é o código enviado a ele). */
export function emailValido(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** `joao.silva@empresa.com` vira `jo***@empresa.com`: mostra para onde foi sem expor o endereço inteiro. */
export function mascararEmail(email: string): string {
  const [usuario = '', dominio = ''] = email.split('@');
  return `${usuario.slice(0, 2)}***@${dominio}`;
}

/** Código de 6 dígitos sem viés (descarta valores que desequilibrariam o resto da divisão). */
export function gerarCodigo(): string {
  const limite = 4_294_000_000; // maior múltiplo de 1.000.000 abaixo de 2^32
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0]! >= limite);
  return String(buf[0]! % 1_000_000).padStart(6, '0');
}

/** O código nunca é guardado: só o hash, amarrado ao id do pedido. */
export async function hashDoCodigo(idDoPedido: string, codigo: string): Promise<string> {
  return hashDaChave(`${idDoPedido}:${codigo}`);
}

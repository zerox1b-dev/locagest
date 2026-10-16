// Licença do aplicativo: identifica este computador, guarda e confere o token assinado pelo servidor de
// licenças e pede a ativação. A internet só é usada na ativação; depois o app confere tudo offline.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { CHAVE_PUBLICA_BASE64 } from './chave-publica.mjs';

/** Endereço do servidor de licenças (Cloudflare Worker). `LOCAGEST_LICENCAS_URL` troca por outro, para testes. */
export const URL_LICENCAS = process.env.LOCAGEST_LICENCAS_URL ?? 'https://locagest-licencas.jgbispo20.workers.dev';

const ARQUIVO_LICENCA = 'licenca.json';

/** Identificador do Windows para este computador (muda só se o Windows for reinstalado). */
function lerMachineGuid() {
  return new Promise((resolver) => {
    if (process.platform !== 'win32') return resolver(null);
    execFile('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { windowsHide: true }, (erro, saida) => {
      const achado = !erro && /MachineGuid\s+REG_SZ\s+(\S+)/i.exec(saida);
      resolver(achado ? achado[1] : null);
    });
  });
}

/**
 * Hash do identificador deste computador: é o que o servidor recebe, nunca o valor cru.
 * Sem o identificador do Windows (outro sistema), usa um código aleatório guardado na pasta de dados.
 */
export async function idDaMaquina(pastaDados) {
  let base = await lerMachineGuid();
  if (!base) {
    const arquivo = join(pastaDados, 'maquina.id');
    if (!existsSync(arquivo)) {
      mkdirSync(pastaDados, { recursive: true });
      writeFileSync(arquivo, createHash('sha256').update(`${Date.now()}-${Math.random()}`).digest('hex'));
    }
    base = readFileSync(arquivo, 'utf8').trim();
  }
  return createHash('sha256').update(`locagest:${base}`).digest('hex');
}

/** Nome sugerido para o computador na tela de ativação. */
export function nomeSugerido() {
  return hostname().slice(0, 60);
}

/**
 * E-mail do administrador escolhido no instalador: terceira linha de `admin-inicial.txt` (UTF-16 com BOM ou UTF-8).
 * O arquivo só existe até o sistema criar o administrador, então isto precisa rodar antes de a API subir.
 */
export function emailDoAdminInicial(arquivo) {
  try {
    const bruto = readFileSync(arquivo);
    const texto = bruto[0] === 0xff && bruto[1] === 0xfe ? bruto.toString('utf16le') : bruto.toString('utf8');
    const email = (texto.replace(/^\uFEFF/, '').split(/\r?\n/)[2] ?? '').trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Confere o token (assinatura e se é deste computador). Devolve os dados do token ou `null`.
 * Passar a chave pública só serve aos testes.
 */
export function conferirToken(token, maquina, chavePublicaBase64 = CHAVE_PUBLICA_BASE64) {
  try {
    const [carga, assinatura, sobra] = String(token).split('.');
    if (!carga || !assinatura || sobra !== undefined) return null;
    const chave = createPublicKey({ key: Buffer.from(chavePublicaBase64, 'base64'), format: 'der', type: 'spki' });
    if (!verify(null, Buffer.from(carga), chave, Buffer.from(assinatura, 'base64url'))) return null;
    const dados = JSON.parse(Buffer.from(carga, 'base64url').toString('utf8'));
    if (dados?.v !== 1 || dados.maq !== maquina) return null;
    return dados;
  } catch {
    return null;
  }
}

export function lerTokenGravado(pastaDados) {
  try {
    return JSON.parse(readFileSync(join(pastaDados, ARQUIVO_LICENCA), 'utf8')).token ?? null;
  } catch {
    return null;
  }
}

export function gravarToken(pastaDados, token) {
  const arquivo = join(pastaDados, ARQUIVO_LICENCA);
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, JSON.stringify({ token }));
}

/** O app já está ativado neste computador? Offline: só confere o token gravado. */
export async function estaLicenciado(pastaDados) {
  const token = lerTokenGravado(pastaDados);
  return token !== null && conferirToken(token, await idDaMaquina(pastaDados)) !== null;
}

/**
 * Pede a ativação ao servidor. `email` é o do administrador (o servidor guarda o da primeira ativação da chave).
 * Resultados:
 *  - `{ ok: true }`: ativado e token gravado;
 *  - `{ limite: true, maximo, maquinas }`: a chave já está em uso no máximo de computadores (escolher qual remover);
 *  - `{ erro }`: mensagem para mostrar.
 */
export async function ativar(pastaDados, { chave, nome, email, substituir }, { url = URL_LICENCAS, buscar = fetch } = {}) {
  const maquina = await idDaMaquina(pastaDados);
  let resposta;
  try {
    resposta = await buscar(`${url}/ativar`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chave, maquina, nome, email, substituir }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { erro: 'Não foi possível falar com o servidor de licenças. Confira a conexão com a internet e tente de novo.' };
  }
  let corpo = null;
  try {
    corpo = await resposta.json();
  } catch {
    // resposta sem JSON: tratada abaixo
  }
  if (resposta.ok && corpo?.token) {
    if (!conferirToken(corpo.token, maquina)) return { erro: 'A resposta do servidor de licenças não pôde ser validada.' };
    gravarToken(pastaDados, corpo.token);
    return { ok: true };
  }
  if (resposta.status === 409 && corpo?.codigo === 'LIMITE') {
    return { limite: true, maximo: corpo.maximo, maquinas: corpo.maquinas };
  }
  return { erro: corpo?.erro ?? 'Não foi possível ativar a licença. Tente novamente.' };
}

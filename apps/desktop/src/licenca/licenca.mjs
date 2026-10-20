// Licença do aplicativo: identifica este computador, guarda e confere o token assinado pelo servidor de
// licenças e pede a ativação. A internet só é usada na ativação; depois o app confere tudo offline.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { CHAVE_PUBLICA_BASE64 } from './chave-publica.mjs';

/** Endereço do servidor de licenças (Cloudflare Worker). `LOCAGEST_LICENCAS_URL` troca por outro, para testes. */
export const URL_LICENCAS = process.env.LOCAGEST_LICENCAS_URL ?? 'https://locagest-licencas.jgbispo20.workers.dev';

const ARQUIVO_LICENCA = 'licenca.json';

/** Identificador do Linux para este computador (`/etc/machine-id`; muda só se o sistema for reinstalado). */
function lerMachineIdLinux() {
  for (const arquivo of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
    try {
      const id = readFileSync(arquivo, 'utf8').trim();
      if (/^[0-9a-f]{32}$/i.test(id)) return id;
    } catch {
      // tenta o próximo
    }
  }
  return null;
}

/** Identificador do sistema para este computador: MachineGuid no Windows, machine-id no Linux. */
function lerMachineGuid() {
  return new Promise((resolver) => {
    if (process.platform === 'linux') return resolver(lerMachineIdLinux());
    if (process.platform !== 'win32') return resolver(null);
    execFile('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { windowsHide: true }, (erro, saida) => {
      const achado = !erro && /MachineGuid\s+REG_SZ\s+(\S+)/i.exec(saida);
      resolver(achado ? achado[1] : null);
    });
  });
}

/**
 * Hash do identificador deste computador: é o que o servidor recebe, nunca o valor cru.
 * Sem o identificador do sistema (outro sistema ou arquivo ilegível), usa um código aleatório guardado na pasta de dados.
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

/** `chaveCifrada` (opcional): a chave de licença protegida pelo Windows, só para o administrador poder revê-la depois. */
export function gravarToken(pastaDados, token, chaveCifrada) {
  const arquivo = join(pastaDados, ARQUIVO_LICENCA);
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, JSON.stringify({ token, ...(chaveCifrada && { chaveCifrada }) }));
}

/** `ABCD-EFGH-JKMN` em maiúsculas e com hífens, qualquer que seja a forma digitada. */
function formatarChave(chave) {
  const limpa = String(chave).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return limpa.replace(/(.{4})(?=.)/g, '$1-');
}

/**
 * Dados da licença deste computador para mostrar na tela, ou `{ ativado: false }`. `protecao` é quem sabe decifrar a
 * chave guardada (no app, o `safeStorage` do Electron); sem ela, ou se a chave não foi guardada, `chave` vem `null`.
 */
export async function lerInfo(pastaDados, protecao, chavePublicaBase64 = CHAVE_PUBLICA_BASE64) {
  const token = lerTokenGravado(pastaDados);
  const dados = token ? conferirToken(token, await idDaMaquina(pastaDados), chavePublicaBase64) : null;
  if (!dados) return { ativado: false };
  let chave = null;
  try {
    const cifrada = JSON.parse(readFileSync(join(pastaDados, ARQUIVO_LICENCA), 'utf8')).chaveCifrada;
    if (cifrada && protecao?.disponivel()) chave = protecao.decifrar(cifrada);
  } catch {
    // sem chave guardada: a tela avisa
  }
  return { ativado: true, nomeComputador: dados.nome, ativadoEm: dados.em, chave };
}

/**
 * Libera a vaga deste computador no servidor e, só se ele confirmar, apaga a licença daqui.
 * Sem internet nada muda: o computador continua ativado.
 */
export async function desativar(pastaDados, { url = URL_LICENCAS, buscar = fetch } = {}) {
  const token = lerTokenGravado(pastaDados);
  if (token) {
    try {
      const resposta = await buscar(`${url}/desativar`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!resposta.ok) {
        const corpo = await resposta.json().catch(() => null);
        return { erro: corpo?.erro ?? 'O servidor de licenças recusou o pedido. Tente novamente.' };
      }
    } catch {
      return { erro: 'Não foi possível falar com o servidor de licenças. Confira a conexão com a internet e tente de novo.' };
    }
  }
  rmSync(join(pastaDados, ARQUIVO_LICENCA), { force: true });
  return { ok: true };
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
export async function ativar(pastaDados, { chave, nome, email, substituir }, { url = URL_LICENCAS, buscar = fetch, protecao, chavePublicaBase64 = CHAVE_PUBLICA_BASE64 } = {}) {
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
    if (!conferirToken(corpo.token, maquina, chavePublicaBase64)) return { erro: 'A resposta do servidor de licenças não pôde ser validada.' };
    gravarToken(pastaDados, corpo.token, protecao?.disponivel() ? protecao.cifrar(formatarChave(chave)) : undefined);
    return { ok: true };
  }
  if (resposta.status === 409 && corpo?.codigo === 'LIMITE') {
    return { limite: true, maximo: corpo.maximo, maquinas: corpo.maquinas };
  }
  return { erro: corpo?.erro ?? 'Não foi possível ativar a licença. Tente novamente.' };
}

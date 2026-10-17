// Pasta dos dados (banco e arquivos): como escolher outra, copiar o que existe e impedir dois computadores de abrirem o
// mesmo banco ao mesmo tempo (o SQLite não aguenta escrita simultânea de máquinas diferentes pela rede).
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join, resolve } from 'node:path';

export const ARQUIVO_BANCO = 'locagest.db';
const ARQUIVO_TRAVA = 'locagest.trava';
/** Sem batida há mais que isto, quem tinha a trava é considerado desligado (queda de energia, processo morto). */
export const VALIDADE_DA_TRAVA_MS = 60_000;
export const INTERVALO_DA_BATIDA_MS = 15_000;

/** Caminho de rede do Windows (\\servidor\pasta). Unidades de rede mapeadas (Z:) não dá para distinguir daqui. */
export const caminhoDeRede = (pasta) => /^[\\/]{2}[^\\/]/.test(pasta);

/** O que há na pasta escolhida: se dá para gravar nela, se já tem um banco e se está vazia. */
export function inspecionarPasta(pasta) {
  const caminho = resolve(pasta);
  const resultado = { pasta: caminho, existe: existsSync(caminho), gravavel: false, temBanco: false, vazia: true, emRede: caminhoDeRede(caminho) };
  try {
    mkdirSync(caminho, { recursive: true });
    resultado.existe = true;
    const teste = join(caminho, `.teste-${process.pid}`);
    writeFileSync(teste, 'ok');
    rmSync(teste, { force: true });
    resultado.gravavel = true;
  } catch {
    return resultado;
  }
  resultado.temBanco = existsSync(join(caminho, ARQUIVO_BANCO));
  resultado.vazia = readdirSync(caminho).filter((n) => n !== ARQUIVO_TRAVA).length === 0;
  return resultado;
}

/**
 * Copia tudo da pasta antiga para a nova (banco com seu log, arquivos gerados). Só roda com o sistema fechado.
 * A pasta antiga não é apagada: fica como cópia de segurança.
 */
export function copiarDados(de, para) {
  const origem = resolve(de);
  const destino = resolve(para);
  if (origem === destino) return;
  if (destino.startsWith(origem + '\\') || destino.startsWith(origem + '/')) throw new Error('A pasta nova não pode ficar dentro da atual.');
  if (existsSync(join(destino, ARQUIVO_BANCO))) throw new Error('A pasta nova já tem um banco de dados; nada foi copiado.');
  mkdirSync(destino, { recursive: true });
  cpSync(origem, destino, { recursive: true, force: false, filter: (arquivo) => !arquivo.endsWith(ARQUIVO_TRAVA) && !/[\\/](anteriores|restauracao-pendente)([\\/]|$)/.test(arquivo) });
}

/** Trava de uso: um arquivo na pasta de dados com o nome do computador e a hora da última batida. */
export function lerTrava(pasta) {
  try {
    const t = JSON.parse(readFileSync(join(pasta, ARQUIVO_TRAVA), 'utf8'));
    return typeof t?.computador === 'string' && typeof t?.batidaEm === 'number' ? t : null;
  } catch {
    return null;
  }
}

function processoVivo(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === 'EPERM';
  }
}

/**
 * Tenta assumir a pasta. Falha se outro computador (ou outro processo) está com ela e deu sinal de vida há pouco.
 * @returns {{ ok: true } | { ok: false, computador: string, desde: number }}
 */
export function assumirPasta(pasta, { agora = Date.now(), computador = hostname(), pid = process.pid } = {}) {
  mkdirSync(pasta, { recursive: true });
  const atual = lerTrava(pasta);
  if (atual && !(atual.computador === computador && atual.pid === pid)) {
    const fresca = agora - atual.batidaEm < VALIDADE_DA_TRAVA_MS;
    const mesmoComputadorMorto = atual.computador === computador && typeof atual.pid === 'number' && !processoVivo(atual.pid);
    if (fresca && !mesmoComputadorMorto) return { ok: false, computador: atual.computador, desde: atual.desdeEm ?? atual.batidaEm };
  }
  const desdeEm = atual && atual.computador === computador && atual.pid === pid ? atual.desdeEm : agora;
  writeFileSync(join(pasta, ARQUIVO_TRAVA), JSON.stringify({ computador, pid, desdeEm, batidaEm: agora }));
  return { ok: true };
}

/** Renova a batida (de tempos em tempos) enquanto o sistema está aberto. */
export function bater(pasta, opcoes = {}) {
  const r = assumirPasta(pasta, opcoes);
  return r.ok;
}

/** Libera a pasta ao fechar, se a trava ainda for deste computador e processo. */
export function liberarPasta(pasta, { computador = hostname(), pid = process.pid } = {}) {
  const atual = lerTrava(pasta);
  if (atual && atual.computador === computador && atual.pid === pid) rmSync(join(pasta, ARQUIVO_TRAVA), { force: true });
}

export const tamanhoDoBanco = (pasta) => {
  try {
    return statSync(join(pasta, ARQUIVO_BANCO)).size;
  } catch {
    return 0;
  }
};

import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, relative, sep } from 'node:path';
import { once } from 'node:events';
import type { Writable } from 'node:stream';
import Database from 'better-sqlite3';
import { Unzip, UnzipInflate, Zip, ZipDeflate, ZipPassThrough } from 'fflate';

/** Cabeçalho do arquivo de backup: de onde veio e quantas migrations o banco tinha. */
export interface InfoDoBackup {
  aplicacao: 'LocaGest';
  formato: 1;
  versao: string;
  criadoEm: string;
  migracoes: number;
}

export const ARQUIVO_BANCO = 'locagest.db';
export const ARQUIVO_INFO = 'backup.json';
export const PASTA_ARQUIVOS = 'storage';

const PASTA_PENDENTE = 'restauracao-pendente';
const PASTA_ANTERIORES = 'anteriores';
/** Teto do que um backup pode ocupar descompactado (proteção contra arquivo malicioso ou corrompido). */
export const LIMITE_DESCOMPACTADO = 8 * 1024 ** 3;

export class ErroDeBackup extends Error {}

/** Arquivos do SQLite que andam juntos: o principal e, em modo WAL, o de log e o de memória compartilhada. */
const ARQUIVOS_DO_BANCO = [ARQUIVO_BANCO, `${ARQUIVO_BANCO}-wal`, `${ARQUIVO_BANCO}-shm`];

export const caminhoPendente = (dataDir: string) => join(dataDir, PASTA_PENDENTE);
export const restauracaoPendente = (dataDir: string) => existsSync(join(caminhoPendente(dataDir), 'pronta.json'));

function* arquivosDaPasta(raiz: string, base = raiz): Generator<{ completo: string; relativo: string }> {
  if (!existsSync(raiz)) return;
  for (const e of readdirSync(raiz, { withFileTypes: true })) {
    const completo = join(raiz, e.name);
    if (e.isDirectory()) yield* arquivosDaPasta(completo, base);
    else if (e.isFile()) yield { completo, relativo: relative(base, completo).split(sep).join('/') };
  }
}

/** Escreve o backup como zip, em fluxo: o banco compactado e os arquivos (PDFs, fotos) guardados como estão. */
export async function escreverZip(saida: Writable, arquivos: { banco: string; pastaArquivos: string; info: InfoDoBackup }): Promise<void> {
  let falha: Error | null = null;
  const zip = new Zip((erro, pedaco, ultimo) => {
    if (erro) {
      falha = erro;
      saida.destroy(erro);
      return;
    }
    saida.write(pedaco);
    if (ultimo) saida.end();
  });

  const empurrar = async (nome: string, origem: string | Uint8Array, comprimir: boolean) => {
    const entrada = comprimir ? new ZipDeflate(nome, { level: 6 }) : new ZipPassThrough(nome);
    zip.add(entrada);
    if (typeof origem === 'string') {
      for await (const pedaco of createReadStream(origem)) {
        entrada.push(pedaco as Uint8Array, false);
        if (saida.writableNeedDrain) await once(saida, 'drain');
      }
      entrada.push(new Uint8Array(0), true);
    } else {
      entrada.push(origem, true);
    }
  };

  await empurrar(ARQUIVO_INFO, new TextEncoder().encode(JSON.stringify(arquivos.info, null, 2)), true);
  await empurrar(ARQUIVO_BANCO, arquivos.banco, true);
  for (const a of arquivosDaPasta(arquivos.pastaArquivos)) await empurrar(`${PASTA_ARQUIVOS}/${a.relativo}`, a.completo, false);
  zip.end();
  if (falha) throw falha;
}

/** Nome do arquivo dentro do zip só vale se ficar dentro da pasta de destino (sem `..`, sem caminho absoluto). */
function destinoSeguro(destino: string, nome: string): string | null {
  if (nome.endsWith('/') || nome.includes('\\') || nome.includes('\0')) return null;
  const alvo = normalize(join(destino, nome));
  return alvo.startsWith(destino + sep) ? alvo : null;
}

/** Descompacta em fluxo só o que um backup do LocaGest tem (banco, cabeçalho e arquivos); o resto é ignorado. */
export async function extrairZip(origem: string, destino: string): Promise<void> {
  mkdirSync(destino, { recursive: true });
  const abertos: Promise<void>[] = [];
  let total = 0;
  let falha: Error | null = null;
  const unzip = new Unzip();
  unzip.register(UnzipInflate);
  unzip.onfile = (arquivo) => {
    const aceito = arquivo.name === ARQUIVO_BANCO || arquivo.name === ARQUIVO_INFO || arquivo.name.startsWith(`${PASTA_ARQUIVOS}/`);
    const alvo = aceito ? destinoSeguro(destino, arquivo.name) : null;
    if (!alvo) return;
    mkdirSync(dirname(alvo), { recursive: true });
    const saida = createWriteStream(alvo);
    abertos.push(new Promise((resolver, rejeitar) => {
      saida.once('finish', resolver);
      saida.once('error', rejeitar);
    }));
    arquivo.ondata = (erro, dados, ultimo) => {
      if (erro) {
        falha = erro;
        saida.destroy();
        return;
      }
      total += dados.length;
      if (total > LIMITE_DESCOMPACTADO) {
        falha = new ErroDeBackup('O backup é grande demais.');
        saida.destroy();
        return;
      }
      saida.write(dados);
      if (ultimo) saida.end();
    };
    arquivo.start();
  };
  for await (const pedaco of createReadStream(origem)) {
    unzip.push(pedaco as Uint8Array);
    if (falha) throw falha;
  }
  unzip.push(new Uint8Array(0), true);
  await Promise.all(abertos);
  if (falha) throw falha;
}

/** Quantas migrations o banco já aplicou (o drizzle guarda uma linha por migration). */
export function migracoesAplicadas(banco: Database.Database): number {
  const existe = banco.prepare("select 1 from sqlite_master where type = 'table' and name = '__drizzle_migrations'").get();
  return existe ? (banco.prepare('select count(*) as n from __drizzle_migrations').get() as { n: number }).n : 0;
}

/** Quantas migrations esta versão do sistema conhece. */
export function migracoesConhecidas(pastaMigrations: string): number {
  const diario = JSON.parse(readFileSync(join(pastaMigrations, 'meta', '_journal.json'), 'utf8')) as { entries: unknown[] };
  return diario.entries.length;
}

/**
 * Confere o conteúdo descompactado antes de aceitá-lo: cabeçalho legível, banco do LocaGest sem corrupção e de uma versão
 * que este sistema entende (um backup de versão mais nova não abre aqui). Devolve o cabeçalho.
 */
export function validarConteudo(pasta: string, migracoesDoSistema: number): InfoDoBackup {
  const arquivoInfo = join(pasta, ARQUIVO_INFO);
  const arquivoBanco = join(pasta, ARQUIVO_BANCO);
  if (!existsSync(arquivoInfo) || !existsSync(arquivoBanco)) throw new ErroDeBackup('Este arquivo não é um backup do LocaGest.');
  let info: InfoDoBackup;
  try {
    info = JSON.parse(readFileSync(arquivoInfo, 'utf8')) as InfoDoBackup;
  } catch {
    throw new ErroDeBackup('Este arquivo não é um backup do LocaGest.');
  }
  if (info.aplicacao !== 'LocaGest' || info.formato !== 1) throw new ErroDeBackup('Este arquivo não é um backup do LocaGest.');

  let banco: Database.Database;
  try {
    banco = new Database(arquivoBanco, { readonly: true, fileMustExist: true });
  } catch {
    throw new ErroDeBackup('O banco dentro do backup está ilegível.');
  }
  try {
    let integridade: unknown;
    try {
      integridade = banco.pragma('integrity_check', { simple: true });
    } catch {
      throw new ErroDeBackup('O banco dentro do backup está corrompido.');
    }
    if (integridade !== 'ok') throw new ErroDeBackup('O banco dentro do backup está corrompido.');
    const tem = banco.prepare("select 1 from sqlite_master where type = 'table' and name = 'usuarios'").get();
    if (!tem) throw new ErroDeBackup('O banco dentro do backup não é do LocaGest.');
    if (migracoesAplicadas(banco) > migracoesDoSistema) {
      throw new ErroDeBackup('Este backup foi feito por uma versão mais nova do LocaGest. Atualize o sistema antes de restaurar.');
    }
  } finally {
    banco.close();
  }
  return info;
}

/** Marca a restauração como pronta: ela é aplicada na próxima vez que o sistema iniciar (o banco atual está em uso). */
export function marcarPronta(dataDir: string, info: InfoDoBackup, agora: string): void {
  writeFileSync(join(caminhoPendente(dataDir), 'pronta.json'), JSON.stringify({ preparadaEm: agora, backup: info }, null, 2));
}

export function cancelarRestauracao(dataDir: string): void {
  rmSync(caminhoPendente(dataDir), { recursive: true, force: true });
}

const moverSeExiste = (de: string, para: string) => {
  if (existsSync(de)) renameSync(de, para);
};

/**
 * Chamada ao iniciar, ANTES de abrir o banco: se há uma restauração pronta, guarda o que existe hoje em
 * `anteriores/antes-da-restauracao-<data>` (nada é apagado) e coloca o banco e os arquivos do backup no lugar.
 * Se algo falhar no meio, devolve tudo ao que era. Devolve a pasta com os dados antigos, ou null se não havia nada a fazer.
 */
export function aplicarRestauracaoPendente(dataDir: string, agora: Date = new Date()): string | null {
  if (!restauracaoPendente(dataDir)) return null;
  const conteudo = join(caminhoPendente(dataDir), 'conteudo');
  if (!existsSync(join(conteudo, ARQUIVO_BANCO))) {
    cancelarRestauracao(dataDir);
    return null;
  }
  const carimbo = agora.toISOString().replace(/[:.]/g, '-');
  const anterior = join(dataDir, PASTA_ANTERIORES, `antes-da-restauracao-${carimbo}`);
  mkdirSync(anterior, { recursive: true });
  const guardados: [string, string][] = [];
  try {
    for (const nome of [...ARQUIVOS_DO_BANCO, PASTA_ARQUIVOS]) {
      const de = join(dataDir, nome);
      if (!existsSync(de)) continue;
      renameSync(de, join(anterior, nome));
      guardados.push([join(anterior, nome), de]);
    }
    renameSync(join(conteudo, ARQUIVO_BANCO), join(dataDir, ARQUIVO_BANCO));
    if (existsSync(join(conteudo, PASTA_ARQUIVOS))) renameSync(join(conteudo, PASTA_ARQUIVOS), join(dataDir, PASTA_ARQUIVOS));
    else mkdirSync(join(dataDir, PASTA_ARQUIVOS), { recursive: true });
  } catch (erro) {
    // Volta ao estado anterior.
    for (const nome of [ARQUIVO_BANCO, PASTA_ARQUIVOS]) rmSync(join(dataDir, nome), { recursive: true, force: true });
    for (const [de, para] of guardados.reverse()) moverSeExiste(de, para);
    throw erro;
  }
  cancelarRestauracao(dataDir);
  return anterior;
}

export const tamanhoDoArquivo = (caminho: string) => statSync(caminho).size;

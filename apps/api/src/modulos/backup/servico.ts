import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { PassThrough, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { backupDevido, proximaOcorrencia, type EstadoAgendamentoBackup, type SalvarAgendamentoBackupInput } from '@locagest/shared';
import type { Db } from '../../db/conexao';
import { ErroNegocio } from '../../erros';
import { ConfiguracoesRepositorio } from '../sistema/configuracoes';
import { relogioDoSistema, type Relogio } from '../sistema/relogio';
import {
  ARQUIVO_BANCO,
  PASTA_ARQUIVOS,
  cancelarRestauracao,
  caminhoPendente,
  escreverZip,
  extrairZip,
  marcarPronta,
  migracoesAplicadas,
  restauracaoPendente,
  validarConteudo,
  ErroDeBackup,
  type InfoDoBackup,
} from './restauracao';

export interface EstadoDoBackup {
  /** Há uma restauração validada esperando o próximo início do sistema. */
  restauracaoPendente: boolean;
  preparadaEm: string | null;
  /** Quando e por qual versão foi feito o backup que vai ser restaurado. */
  backupFeitoEm: string | null;
  backupDaVersao: string | null;
}

export interface OpcoesBackup {
  /** Pasta dos dados (banco e arquivos). */
  dataDir: string;
  versao: string;
  /** Migrations que esta versão do sistema conhece; um backup com mais que isso vem de versão mais nova. */
  migracoesDoSistema: number;
  /** Maior arquivo de backup aceito no envio, em bytes. */
  limiteEnvioBytes: number;
  relogio?: Relogio;
}

const dois = (n: number) => String(n).padStart(2, '0');

/** Depois de uma tentativa que falhou, espera este tempo antes de tentar de novo (evita insistir a cada minuto). */
const ESPERA_APOS_FALHA_MS = 30 * 60_000;
/** Só estes arquivos da pasta são do backup automático (e só eles são apagados na limpeza das cópias antigas). */
const PADRAO_AUTOMATICO = /^locagest-backup-auto-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/;

/**
 * Backup completo (banco + arquivos gerados) e restauração. O banco em uso nunca é trocado por baixo do sistema:
 * a restauração é conferida, guardada à parte e aplicada no próximo início (ver `aplicarRestauracaoPendente`).
 */
export class BackupServico {
  private readonly relogio: Relogio;
  private ocupado = false;

  constructor(
    private readonly db: Db,
    private readonly o: OpcoesBackup,
  ) {
    this.relogio = o.relogio ?? relogioDoSistema;
  }

  estado(): EstadoDoBackup {
    if (!restauracaoPendente(this.o.dataDir)) return { restauracaoPendente: false, preparadaEm: null, backupFeitoEm: null, backupDaVersao: null };
    try {
      const p = JSON.parse(readFileSync(join(caminhoPendente(this.o.dataDir), 'pronta.json'), 'utf8')) as { preparadaEm: string; backup: InfoDoBackup };
      return { restauracaoPendente: true, preparadaEm: p.preparadaEm, backupFeitoEm: p.backup.criadoEm, backupDaVersao: p.backup.versao };
    } catch {
      return { restauracaoPendente: true, preparadaEm: null, backupFeitoEm: null, backupDaVersao: null };
    }
  }

  private nomeDoArquivo(): string {
    const d = this.relogio();
    return `locagest-backup-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}-${dois(d.getHours())}${dois(d.getMinutes())}.zip`;
  }

  /** Copia o banco com a API de backup do SQLite (consistente mesmo com o sistema em uso) e devolve o zip em fluxo. */
  async criar(): Promise<{ nome: string; fluxo: Readable }> {
    if (this.ocupado) throw new ErroNegocio('Já existe um backup ou uma restauração em andamento.', 409);
    this.ocupado = true;
    const temporaria = join(this.o.dataDir, `backup-em-andamento-${this.relogio().getTime()}`);
    mkdirSync(temporaria, { recursive: true });
    try {
      const copia = join(temporaria, ARQUIVO_BANCO);
      await this.db.$client.backup(copia);
      const info: InfoDoBackup = {
        aplicacao: 'LocaGest',
        formato: 1,
        versao: this.o.versao,
        criadoEm: this.relogio().toISOString(),
        migracoes: migracoesAplicadas(this.db.$client),
      };
      const fluxo = new PassThrough();
      const limpar = () => {
        rmSync(temporaria, { recursive: true, force: true });
        this.ocupado = false;
      };
      fluxo.once('close', limpar);
      escreverZip(fluxo, { banco: copia, pastaArquivos: join(this.o.dataDir, PASTA_ARQUIVOS), info }).catch((e) => fluxo.destroy(e));
      return { nome: this.nomeDoArquivo(), fluxo };
    } catch (erro) {
      rmSync(temporaria, { recursive: true, force: true });
      this.ocupado = false;
      throw erro;
    }
  }

  // ---------- Backup automático ----------

  private get config() {
    return new ConfiguracoesRepositorio(this.db);
  }

  /** A agenda do backup automático e como foi a última tentativa. */
  agendamento(): EstadoAgendamentoBackup {
    const repo = this.config;
    const a = repo.agendamentoDeBackup();
    const s = repo.situacaoDoBackup();
    const proximo = a.pasta ? proximaOcorrencia(a, this.relogio()) : null;
    return {
      ...a,
      ativo: a.pasta !== null,
      ultimoEm: s.ultimoEm,
      ultimoResultado: s.resultado,
      ultimoErro: s.erro,
      ultimoArquivo: s.arquivo,
      proximoEm: proximo ? proximo.toISOString() : null,
    };
  }

  /** Confere a pasta (existe ou é criada, dá para gravar nela e fica fora da pasta dos dados) e guarda a agenda. */
  salvarAgendamento(entrada: SalvarAgendamentoBackupInput): EstadoAgendamentoBackup {
    if (entrada.pasta) {
      const problema = this.problemaDaPasta(entrada.pasta);
      if (problema) throw new ErroNegocio(problema, 400, { pasta: problema });
    }
    this.db.transaction((tx) => new ConfiguracoesRepositorio(tx).gravarAgendamentoDeBackup(entrada, this.relogio().toISOString()));
    return this.agendamento();
  }

  private problemaDaPasta(pasta: string): string | null {
    if (!isAbsolute(pasta)) return 'Informe o caminho completo da pasta (por exemplo, D:\\Backups).';
    const dentro = relative(resolve(this.o.dataDir), resolve(pasta));
    if (dentro === '' || (!dentro.startsWith('..') && !isAbsolute(dentro))) return 'Escolha uma pasta fora da pasta dos dados do sistema.';
    try {
      mkdirSync(pasta, { recursive: true });
      const teste = join(pasta, `.locagest-teste-${this.relogio().getTime()}`);
      writeFileSync(teste, 'ok');
      rmSync(teste, { force: true });
      return null;
    } catch {
      return 'Não foi possível gravar nesta pasta. Escolha outra ou confira a permissão de acesso.';
    }
  }

  /** Faz o backup agora, na pasta da agenda (o botão "Fazer backup agora"). Falha com mensagem se não der. */
  async executarAgora(): Promise<EstadoAgendamentoBackup> {
    const a = this.config.agendamentoDeBackup();
    if (!a.pasta) throw new ErroNegocio('Escolha a pasta do backup automático antes.', 409);
    const erro = await this.gravarNaPasta(a.pasta, a.manter);
    if (erro) throw new ErroNegocio(`Não foi possível gravar o backup: ${erro}`, 500);
    return this.agendamento();
  }

  /**
   * Chamado de tempos em tempos pelo agendador: faz o backup se a agenda estiver devendo (ver `backupDevido`) e não houver outro em andamento.
   * Depois de uma falha, só tenta de novo passados 30 minutos. Devolve true se gravou um backup.
   */
  async verificarAgendamento(agora: Date = this.relogio()): Promise<boolean> {
    const repo = this.config;
    const a = repo.agendamentoDeBackup();
    if (!a.pasta || this.ocupado) return false;
    const s = repo.situacaoDoBackup();
    if (!backupDevido(a, s.ultimoEm ? new Date(s.ultimoEm) : null, new Date(repo.backupConfiguradoEm()), agora)) return false;
    if (s.resultado === 'erro' && s.tentativaEm && agora.getTime() - new Date(s.tentativaEm).getTime() < ESPERA_APOS_FALHA_MS) return false;
    return (await this.gravarNaPasta(a.pasta, a.manter)) === null;
  }

  /** Grava o zip na pasta (primeiro como .parcial, para nunca ficar um arquivo pela metade com nome de backup) e apaga as cópias automáticas que passam do limite. Devolve a mensagem de erro, ou null se deu certo. */
  private async gravarNaPasta(pasta: string, manter: number): Promise<string | null> {
    const repo = this.config;
    try {
      mkdirSync(pasta, { recursive: true });
      const { fluxo } = await this.criar();
      const d = this.relogio();
      const nome = `locagest-backup-auto-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}-${dois(d.getHours())}${dois(d.getMinutes())}.zip`;
      const parcial = join(pasta, `${nome}.parcial`);
      try {
        await pipeline(fluxo, createWriteStream(parcial));
        renameSync(parcial, join(pasta, nome));
      } catch (e) {
        rmSync(parcial, { force: true });
        throw e;
      }
      this.apagarCopiasAntigas(pasta, manter);
      repo.registrarTentativaDeBackup({ agora: this.relogio().toISOString(), ok: true, arquivo: nome });
      return null;
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Erro desconhecido.';
      repo.registrarTentativaDeBackup({ agora: this.relogio().toISOString(), ok: false, erro: mensagem });
      return mensagem;
    }
  }

  private apagarCopiasAntigas(pasta: string, manter: number): void {
    const copias = readdirSync(pasta).filter((n) => PADRAO_AUTOMATICO.test(n)).sort();
    for (const antiga of copias.slice(0, Math.max(0, copias.length - manter))) rmSync(join(pasta, antiga), { force: true });
  }

  /** Recebe o zip, confere o conteúdo e deixa a restauração pronta para o próximo início do sistema. */
  async receber(corpo: Readable): Promise<EstadoDoBackup> {
    if (this.ocupado) throw new ErroNegocio('Já existe um backup ou uma restauração em andamento.', 409);
    this.ocupado = true;
    const pasta = caminhoPendente(this.o.dataDir);
    try {
      cancelarRestauracao(this.o.dataDir);
      mkdirSync(pasta, { recursive: true });
      const envio = join(pasta, 'envio.zip');
      let recebidos = 0;
      corpo.on('data', (pedaco: Buffer) => {
        recebidos += pedaco.length;
        if (recebidos > this.o.limiteEnvioBytes) corpo.destroy(new ErroDeBackup('O arquivo é grande demais.'));
      });
      await pipeline(corpo, createWriteStream(envio));
      if (recebidos === 0) throw new ErroDeBackup('Nenhum arquivo foi enviado.');
      const conteudo = join(pasta, 'conteudo');
      try {
        await extrairZip(envio, conteudo);
      } catch (e) {
        if (e instanceof ErroDeBackup) throw e;
        throw new ErroDeBackup('Este arquivo não é um backup do LocaGest.');
      }
      rmSync(envio, { force: true });
      const info = validarConteudo(conteudo, this.o.migracoesDoSistema);
      marcarPronta(this.o.dataDir, info, this.relogio().toISOString());
      return this.estado();
    } catch (erro) {
      cancelarRestauracao(this.o.dataDir);
      if (erro instanceof ErroDeBackup) throw new ErroNegocio(erro.message, 400);
      throw erro;
    } finally {
      this.ocupado = false;
    }
  }

  cancelar(): EstadoDoBackup {
    if (existsSync(caminhoPendente(this.o.dataDir))) cancelarRestauracao(this.o.dataDir);
    return this.estado();
  }
}

import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Db } from '../../db/conexao';
import { ErroNegocio } from '../../erros';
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

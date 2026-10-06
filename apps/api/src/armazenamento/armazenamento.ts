import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

/**
 * Onde ficam os arquivos (fotos, PDFs). Hoje é a pasta de dados no disco; trocar por outro
 * disco ou serviço de objetos é só escrever outra implementação desta interface.
 * As chaves são sempre geradas pelo sistema (ex.: `produtos/12/foto-1.png`), nunca vêm do usuário.
 */
export interface Armazenamento {
  salvar(chave: string, conteudo: Buffer): Promise<void>;
  ler(chave: string): Promise<Buffer | null>;
  remover(chave: string): Promise<void>;
}

export class ArmazenamentoEmDisco implements Armazenamento {
  private readonly raiz: string;

  constructor(raiz: string) {
    this.raiz = resolve(raiz);
  }

  private caminho(chave: string): string {
    const completo = resolve(this.raiz, chave);
    if (!completo.startsWith(this.raiz + sep)) throw new Error('Chave de arquivo inválida.');
    return completo;
  }

  async salvar(chave: string, conteudo: Buffer): Promise<void> {
    const destino = this.caminho(chave);
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, conteudo);
  }

  async ler(chave: string): Promise<Buffer | null> {
    try {
      return await readFile(this.caminho(chave));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  async remover(chave: string): Promise<void> {
    await rm(this.caminho(chave), { force: true });
  }
}

/** Para testes. */
export class ArmazenamentoEmMemoria implements Armazenamento {
  readonly arquivos = new Map<string, Buffer>();

  async salvar(chave: string, conteudo: Buffer) {
    this.arquivos.set(chave, conteudo);
  }
  async ler(chave: string) {
    return this.arquivos.get(chave) ?? null;
  }
  async remover(chave: string) {
    this.arquivos.delete(chave);
  }
}

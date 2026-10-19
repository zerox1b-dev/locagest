import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { formatarCnpj, formatarTelefone, type Aparencia, type ChaveFonte } from '@locagest/shared';
import { eq } from 'drizzle-orm';
import type { Armazenamento } from '../armazenamento/armazenamento';
import type { Db } from '../db/conexao';
import { empresa } from '../db/schema';
import { ConfiguracoesRepositorio } from '../modulos/sistema/configuracoes';

/** Escapa HTML: nenhum texto digitado entra no PDF sem passar por aqui. */
export function escapar(texto: string | null | undefined): string {
  return (texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const fontesEmBase64 = new Map<string, string>();

/**
 * A fonte escolhida em Configurações, embutida no próprio HTML: o PDF não depende de internet nem de fonte
 * instalada. Todas as fontes do sistema são pacotes `@fontsource-variable/<chave>` com o arquivo latino.
 */
export function fonteEmbutida(escolhida: ChaveFonte = 'inter'): string {
  // A fonte do sistema (Segoe UI) não existe fora do Windows: o PDF usa Inter, hospedada no projeto, para sair igual em qualquer computador.
  const chave = escolhida === 'sistema' ? 'inter' : escolhida;
  let base64 = fontesEmBase64.get(chave);
  if (base64 === undefined) {
    const require = createRequire(import.meta.url);
    const pasta = dirname(require.resolve(`@fontsource-variable/${chave}/package.json`));
    base64 = readFileSync(join(pasta, 'files', `${chave}-latin-wght-normal.woff2`)).toString('base64');
    fontesEmBase64.set(chave, base64);
  }
  return base64;
}

/** Cor de destaque e fonte dos PDFs (vêm de Configurações > Aparência). */
export function aparenciaDoPdf(db: Db): Pick<Aparencia, 'corDestaque' | 'fonte'> {
  const { corDestaque, fonte } = new ConfiguracoesRepositorio(db).aparencia();
  return { corDestaque, fonte };
}

export const COR_DESTAQUE_PADRAO = '#0067C0';

/** Só aceita cor no formato #RRGGBB; qualquer outra coisa cai no padrão. */
export const corValida = (cor: string | undefined) => (/^#[0-9a-fA-F]{6}$/.test(cor ?? '') ? cor! : COR_DESTAQUE_PADRAO);

export interface DadosEmpresaPdf {
  razaoSocial: string | null;
  cnpj: string | null;
  endereco: string | null;
  telefone: string | null;
  email: string | null;
  /** Logotipo já como data URI (data:image/png;base64,...). */
  logotipo: string | null;
  /** Logotipo como marca d'água de fundo no contrato (precisa de logotipo). */
  logotipoMarcaDagua: boolean;
  rodape: string | null;
}

/** Dados da empresa do cliente (todos opcionais), com o logotipo já embutido. */
export async function carregarEmpresaPdf(db: Db, armazenamento: Armazenamento): Promise<DadosEmpresaPdf | null> {
  const e = db.select().from(empresa).where(eq(empresa.id, 1)).get();
  if (!e) return null;
  let logotipo: string | null = null;
  if (e.logotipoCaminho) {
    const bytes = await armazenamento.ler(e.logotipoCaminho);
    const tipo = e.logotipoCaminho.endsWith('.png') ? 'image/png' : e.logotipoCaminho.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    if (bytes) logotipo = `data:${tipo};base64,${bytes.toString('base64')}`;
  }
  return {
    razaoSocial: e.razaoSocial,
    cnpj: e.cnpj ? formatarCnpj(e.cnpj) : null,
    endereco: e.endereco,
    telefone: e.telefone ? formatarTelefone(e.telefone) : null,
    email: e.email,
    logotipo,
    logotipoMarcaDagua: e.logotipoMarcaDagua,
    rodape: e.rodape,
  };
}

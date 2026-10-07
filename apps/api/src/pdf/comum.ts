import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { eq } from 'drizzle-orm';
import type { Armazenamento } from '../armazenamento/armazenamento';
import type { Db } from '../db/conexao';
import { empresa } from '../db/schema';

/** Escapa HTML: nenhum texto digitado entra no PDF sem passar por aqui. */
export function escapar(texto: string | null | undefined): string {
  return (texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

let fonteEmBase64: string | null = null;
/** Inter embutida no próprio HTML: o PDF não depende de internet nem de fonte instalada. */
export function fonteInter(): string {
  if (fonteEmBase64 === null) {
    const require = createRequire(import.meta.url);
    const pasta = dirname(require.resolve('@fontsource-variable/inter/package.json'));
    fonteEmBase64 = readFileSync(join(pasta, 'files', 'inter-latin-wght-normal.woff2')).toString('base64');
  }
  return fonteEmBase64;
}

export const COR_DESTAQUE_PADRAO = '#1D4ED8';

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
    cnpj: e.cnpj,
    endereco: e.endereco,
    telefone: e.telefone,
    email: e.email,
    logotipo,
    rodape: e.rodape,
  };
}

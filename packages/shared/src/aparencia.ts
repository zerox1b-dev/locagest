import { z } from 'zod';
import { ESCOLHAS_DE_FUNDO_LOGIN, type ChaveFundoLogin, type EscolhaFundoLogin } from './fundos-login';

/**
 * Aparência que o cliente escolhe em Configurações > Aparência: cor de destaque, fonte e arredondamento.
 * Vale para a tela e para os PDFs (cor e fonte). Os valores ficam em tokens centralizados (variáveis CSS).
 */

export interface FonteDoSistema {
  chave: string;
  rotulo: string;
  /** Nome da família como o pacote `@fontsource-variable/*` a declara. */
  familia: string;
}

/** Fontes hospedadas no próprio sistema (nada vem de CDN); o cliente escolhe entre elas, sem enviar fonte própria. */
export const FONTES = [
  { chave: 'sistema', rotulo: 'Sistema (Segoe UI no Windows)', familia: 'Segoe UI Variable Text' },
  { chave: 'inter', rotulo: 'Inter', familia: 'Inter Variable' },
  { chave: 'open-sans', rotulo: 'Open Sans', familia: 'Open Sans Variable' },
  { chave: 'source-sans-3', rotulo: 'Source Sans 3', familia: 'Source Sans 3 Variable' },
  { chave: 'nunito-sans', rotulo: 'Nunito Sans', familia: 'Nunito Sans Variable' },
  { chave: 'ibm-plex-sans', rotulo: 'IBM Plex Sans', familia: 'IBM Plex Sans Variable' },
] as const satisfies readonly FonteDoSistema[];
export type ChaveFonte = (typeof FONTES)[number]['chave'];
export const CHAVES_FONTE = FONTES.map((f) => f.chave) as [ChaveFonte, ...ChaveFonte[]];

export const RAIOS = [
  { chave: 'reto', rotulo: 'Reto', valor: '0rem' },
  { chave: 'pequeno', rotulo: 'Pequeno', valor: '0.3rem' },
  { chave: 'medio', rotulo: 'Médio', valor: '0.5rem' },
  { chave: 'grande', rotulo: 'Grande', valor: '0.85rem' },
] as const;
export type ChaveRaio = (typeof RAIOS)[number]['chave'];
export const CHAVES_RAIO = RAIOS.map((r) => r.chave) as [ChaveRaio, ...ChaveRaio[]];

export interface Aparencia {
  /** Cor de destaque em #RRGGBB. */
  corDestaque: string;
  fonte: ChaveFonte;
  arredondamento: ChaveRaio;
  /** Imagem do fundo da tela de login: uma cena fixa, ou `automatico` (pelo ramo da empresa, vindo do CNPJ). */
  fundoLogin: EscolhaFundoLogin;
}

/** O que a tela de login (sem usuário) recebe: a aparência e qual cena mostrar de fato, sem expor o CNAE da empresa. */
export interface AparenciaPublica extends Aparencia {
  fundoLoginEfetivo: ChaveFundoLogin;
}

export const APARENCIA_PADRAO: Aparencia = { corDestaque: '#0067C0', fonte: 'sistema', arredondamento: 'medio', fundoLogin: 'automatico' };

/** Cores prontas para escolher; todas passam na validação de contraste. */
export const CORES_SUGERIDAS = [
  { rotulo: 'Azul Windows', hex: '#0067C0' },
  { rotulo: 'Azul escuro', hex: '#1D4ED8' },
  { rotulo: 'Verde', hex: '#15803D' },
  { rotulo: 'Turquesa', hex: '#0F766E' },
  { rotulo: 'Roxo', hex: '#6D28D9' },
  { rotulo: 'Vermelho', hex: '#B91C1C' },
  { rotulo: 'Laranja', hex: '#C2410C' },
  { rotulo: 'Grafite', hex: '#334155' },
] as const;

const HEX = /^#[0-9a-fA-F]{6}$/;

function canalLinear(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Luminância relativa (WCAG) de uma cor #RRGGBB. */
export function luminancia(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * canalLinear((n >> 16) & 255) + 0.7152 * canalLinear((n >> 8) & 255) + 0.0722 * canalLinear(n & 255);
}

/** Razão de contraste entre branco e a cor (1 a 21). Texto branco sobre o destaque precisa de pelo menos 4,5. */
export const contrasteComBranco = (hex: string) => 1.05 / (luminancia(hex) + 0.05);
export const CONTRASTE_MINIMO = 4.5;

/** Mensagem de erro se a cor não serve como destaque (botões têm texto branco), ou null se serve. */
export function problemaDaCor(hex: string): string | null {
  if (!HEX.test(hex)) return 'Use uma cor no formato #RRGGBB.';
  if (contrasteComBranco(hex) < CONTRASTE_MINIMO) return 'Essa cor é clara demais: o texto branco dos botões não ficaria legível. Escolha uma mais escura.';
  return null;
}

export const aparenciaSchema = z.object({
  corDestaque: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .superRefine((v, ctx) => {
      const problema = problemaDaCor(v);
      if (problema) ctx.addIssue({ code: 'custom', message: problema });
    }),
  fonte: z.enum(CHAVES_FONTE, 'Escolha uma das fontes da lista.'),
  arredondamento: z.enum(CHAVES_RAIO, 'Escolha uma das opções de arredondamento.'),
  fundoLogin: z.enum(ESCOLHAS_DE_FUNDO_LOGIN, 'Escolha uma das imagens da lista.').default('automatico'),
});

/**
 * Variáveis CSS (tokens) que a aparência define. A tela aplica na raiz do documento; o resto deriva delas.
 * A cor escolhida é `--cor-destaque`; `--primary` sai dela (igual no modo claro, clareada no escuro).
 */
export function variaveisCss(a: Pick<Aparencia, 'corDestaque' | 'fonte' | 'arredondamento'>): Record<'--cor-destaque' | '--fonte' | '--radius', string> {
  const fonte = FONTES.find((f) => f.chave === a.fonte) ?? FONTES[0];
  const raio = RAIOS.find((r) => r.chave === a.arredondamento) ?? RAIOS[2];
  return {
    '--cor-destaque': a.corDestaque,
    // A fonte do sistema entra com a pilha do Windows e Inter (hospedada) como substituta em outros sistemas.
    '--fonte': fonte.chave === 'sistema' ? `"Segoe UI Variable Text", "Segoe UI", 'Inter Variable', ui-sans-serif, system-ui, sans-serif` : `'${fonte.familia}', ui-sans-serif, system-ui, sans-serif`,
    '--radius': raio.valor,
  };
}

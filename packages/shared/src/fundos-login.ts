/**
 * Fundo da tela de login. A imagem pode ser escolhida pelo administrador ou vir do ramo da empresa: o CNAE principal do CNPJ dela
 * (os dois primeiros dígitos, a divisão) aponta uma das cenas abaixo. As imagens ficam em `apps/web/public/login/<chave>.jpg`.
 */
export interface FundoDeLogin {
  chave: string;
  rotulo: string;
  /** Para que ramos a cena serve (aparece na tela de escolha). */
  descricao: string;
}

export const FUNDOS_LOGIN = [
  { chave: 'padrao', rotulo: 'Pátio de equipamentos', descricao: 'A cena de sempre; vale quando o ramo da empresa não é conhecido.' },
  { chave: 'obra', rotulo: 'Obra e construção', descricao: 'Construção, obras e aluguel de máquinas e equipamentos.' },
  { chave: 'industria', rotulo: 'Indústria', descricao: 'Extração e indústrias de transformação.' },
  { chave: 'comercio', rotulo: 'Comércio e logística', descricao: 'Comércio, transporte e armazenagem.' },
  { chave: 'agro', rotulo: 'Agro e campo', descricao: 'Agricultura, pecuária, produção florestal e pesca.' },
  { chave: 'servicos', rotulo: 'Serviços e escritório', descricao: 'Serviços em geral, escritórios e demais atividades.' },
] as const satisfies readonly FundoDeLogin[];

export type ChaveFundoLogin = (typeof FUNDOS_LOGIN)[number]['chave'];
export const CHAVES_FUNDO_LOGIN = FUNDOS_LOGIN.map((f) => f.chave) as [ChaveFundoLogin, ...ChaveFundoLogin[]];

/** `automatico` segue o CNAE da empresa; as demais escolhas fixam a imagem. */
export const ESCOLHAS_DE_FUNDO_LOGIN = ['automatico', ...CHAVES_FUNDO_LOGIN] as const;
export type EscolhaFundoLogin = (typeof ESCOLHAS_DE_FUNDO_LOGIN)[number];

/** Divisão do CNAE (dois dígitos) a partir do código ("4399103", 4399103, "4399103 - Serviços...", "43.99-1-03"). Sem código legível: null. */
export function divisaoDoCnae(cnae: string | number | null | undefined): string | null {
  if (cnae === null || cnae === undefined) return null;
  const digitos = String(cnae).replace(/\D/g, '');
  // Código de 7 dígitos (ou 5 sem o sufixo): a divisão são os dois primeiros.
  if (digitos.length < 5) return null;
  const divisao = digitos.slice(0, 2);
  return Number(divisao) >= 1 && Number(divisao) <= 99 ? divisao : null;
}

/**
 * Cena de uma divisão do CNAE 2.0. Obra reúne construção (41 a 43) e o aluguel de máquinas e equipamentos (77), que é o ramo do LocaGest.
 * Divisão desconhecida ou ausente: a cena padrão.
 */
export function fundoDaDivisao(divisao: string | null | undefined): ChaveFundoLogin {
  if (!divisao || !/^\d{2}$/.test(divisao)) return 'padrao';
  const n = Number(divisao);
  if (n === 77 || (n >= 41 && n <= 43)) return 'obra';
  if (n >= 1 && n <= 3) return 'agro';
  if (n >= 5 && n <= 33) return 'industria';
  if (n >= 45 && n <= 53) return 'comercio';
  if ((n >= 35 && n <= 39) || (n >= 55 && n <= 99)) return 'servicos';
  return 'padrao';
}

/** A cena que o login mostra: a escolhida, ou (automático) a do ramo da empresa. */
export function fundoEfetivoDoLogin(escolha: EscolhaFundoLogin, divisaoDaEmpresa: string | null | undefined): ChaveFundoLogin {
  return escolha === 'automatico' ? fundoDaDivisao(divisaoDaEmpresa) : escolha;
}

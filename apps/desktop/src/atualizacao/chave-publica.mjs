// Chaves públicas que conferem a assinatura das atualizações (as privadas ficam só com quem publica, fora do git).
// Gerada por scripts/gerar-chave-atualizacao.mjs. Cada canal tem o seu par: uma versão beta nunca é aceita por um
// app estável, e vice-versa.
//  - estável: apps/desktop/.chave-privada-atualizacao.txt
//  - beta (desenvolvimento): apps/desktop/.chave-privada-atualizacao-beta.txt
export const CHAVE_PUBLICA_ATUALIZACAO_BASE64 = 'MCowBQYDK2VwAyEAdjhP1hMQi3raPceIwrTYPLiZrWkZNaYhRp2I9oSqcvs=';
export const CHAVE_PUBLICA_BETA_BASE64 = 'MCowBQYDK2VwAyEAit2YP+W1aRphTm/eSMV9EGv4rFfBHu2D2EhzsaCWoP4=';

/** O canal vem da versão: `0.1.140-beta` é beta; `0.1.140` é estável. */
export const ehVersaoBeta = (versao) => /-beta(\.|$)/.test(String(versao));
export const chavePublicaDaVersao = (versao) => (ehVersaoBeta(versao) ? CHAVE_PUBLICA_BETA_BASE64 : CHAVE_PUBLICA_ATUALIZACAO_BASE64);

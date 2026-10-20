// Chaves públicas que conferem a assinatura das atualizações (as privadas ficam só com quem publica, fora do git).
// Gerada por scripts/gerar-chave-atualizacao.mjs. Cada canal tem o seu par: uma versão beta nunca é aceita por um
// app estável, e vice-versa.
//  - estável: apps/desktop/.chave-privada-atualizacao.txt
//  - estável do Linux: apps/desktop/.chave-privada-atualizacao-linux.txt
//  - beta (desenvolvimento): apps/desktop/.chave-privada-atualizacao-beta.txt
export const CHAVE_PUBLICA_ATUALIZACAO_BASE64 = 'MCowBQYDK2VwAyEAdjhP1hMQi3raPceIwrTYPLiZrWkZNaYhRp2I9oSqcvs=';
// Linux estável: par próprio (a chave estável do Windows não assina o Linux). A beta é a mesma nos dois sistemas.
export const CHAVE_PUBLICA_ATUALIZACAO_LINUX_BASE64 = 'MCowBQYDK2VwAyEA1oo+r8qJKf4zbB7Be9rjoOkRNrWI7O38H+5CJSE73nU=';
export const CHAVE_PUBLICA_BETA_BASE64 = 'MCowBQYDK2VwAyEA21LASfdWbpbsYrVwWcbytBl7NIdiejyXYshYTswPwXA=';

/** O canal vem da versão: `1.0.0-beta.3` é beta; `1.0.0` é estável. */
export const ehVersaoBeta = (versao) => /-beta(\.|$)/.test(String(versao));
export const chavePublicaDaVersao = (versao, plataforma = process.platform) =>
  ehVersaoBeta(versao) ? CHAVE_PUBLICA_BETA_BASE64 : plataforma === 'linux' ? CHAVE_PUBLICA_ATUALIZACAO_LINUX_BASE64 : CHAVE_PUBLICA_ATUALIZACAO_BASE64;

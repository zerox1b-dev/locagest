// Versão do instalador, no padrão semântico usado no mundo todo:
//   estável:  M.m.p              (1.0.0, depois 1.0.1 nas correções)
//   beta:     M.m.p-beta.N       (1.0.0-beta.1, 1.0.0-beta.2, ... até sair a 1.0.0)
// A base (M.m.p) é a `version` do apps/desktop/package.json. O número N da beta é o próximo depois das betas dessa base
// que já foram publicadas no repositório de downloads (conta pelas tags `v<base>-beta.N`).
import { execFileSync } from 'node:child_process';

/** Base da versão do sistema em que se roda: `versaoBase.<sistema>` do package.json (ex.: linux), ou a `version`. */
export const pacoteDaPlataforma = (pkg, plataforma) => pkg.versaoBase?.[plataforma] ?? pkg.version;

/** Aceita só `M.m.p`: a base da linha de versão (sem sufixo). */
export function baseDaVersao(versaoDoPacote) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(String(versaoDoPacote).trim());
  if (!m) throw new Error(`Versão do package.json inválida: "${versaoDoPacote}". Use o formato 1.0.0.`);
  return `${m[1]}.${m[2]}.${m[3]}`;
}

/** Número da próxima beta da base, olhando as tags já publicadas (as de outras bases e as estáveis não contam). */
export function proximaBeta(base, tags) {
  const prefixo = `v${base}-beta.`;
  let maior = 0;
  for (const tag of tags) {
    if (!tag.startsWith(prefixo)) continue;
    const n = Number(tag.slice(prefixo.length));
    if (Number.isInteger(n) && n > maior) maior = n;
  }
  return maior + 1;
}

export const versaoBeta = (base, numero) => `${base}-beta.${numero}`;

/** Tags das releases já publicadas no repositório de downloads (precisa do `gh` logado). */
export function tagsPublicadas(repo) {
  const saida = execFileSync('gh', ['release', 'list', '--repo', repo, '--limit', '300', '--json', 'tagName', '--jq', '.[].tagName'], { encoding: 'utf8' });
  return saida.split(/\r?\n/).filter(Boolean);
}

/**
 * Versão do instalador do canal. Na beta, `LOCAGEST_BETA_N` força o número (testes locais, sem internet);
 * sem ele consulta as releases; se não conseguir consultar, usa 1 e avisa (o `publicar --enviar` recusa esse caso).
 */
export function resolverVersao({ pacote, canal, repo, aviso = console.warn }) {
  const base = baseDaVersao(pacote);
  if (canal !== 'beta') return { versao: base, consultou: true };
  const forcado = process.env.LOCAGEST_BETA_N;
  if (forcado) return { versao: versaoBeta(base, Number(forcado)), consultou: true };
  try {
    return { versao: versaoBeta(base, proximaBeta(base, tagsPublicadas(repo))), consultou: true };
  } catch {
    aviso('Não consegui consultar as releases (o gh está logado?). Usando beta.1 só para o ensaio.');
    return { versao: versaoBeta(base, 1), consultou: false };
  }
}

// Comparação de versões do LocaGest no padrão semântico (M.m.p, com pré-lançamento opcional como -beta.N), só o suficiente
// para saber se uma versão é anterior a outra. Uma beta vale menos que a final de mesma base (1.0.0-beta.3 < 1.0.0) e
// as betas se ordenam pelo número (1.0.0-beta.2 < 1.0.0-beta.10).

function partes(versao) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(versao).trim());
  return m ? { numeros: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] === undefined ? null : m[4].split('.') } : null;
}

/** Compara os identificadores do pré-lançamento (regra do semver): número < texto, número por valor, texto por ordem alfabética. */
function compararPre(a, b) {
  if (a === null && b === null) return 0;
  if (a === null) return 1; // sem pré-lançamento (final) é maior
  if (b === null) return -1;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const na = /^\d+$/.test(a[i]);
    const nb = /^\d+$/.test(b[i]);
    if (na && nb) {
      if (Number(a[i]) !== Number(b[i])) return Number(a[i]) < Number(b[i]) ? -1 : 1;
    } else if (na !== nb) {
      return na ? -1 : 1;
    } else if (a[i] !== b[i]) {
      return a[i] < b[i] ? -1 : 1;
    }
  }
  return 0;
}

/** true se `nova` é uma versão ANTERIOR a `atual`; versão ilegível nunca conta como anterior. */
export function ehMaisAntiga(nova, atual) {
  const a = partes(nova);
  const b = partes(atual);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a.numeros[i] !== b.numeros[i]) return a.numeros[i] < b.numeros[i];
  }
  return compararPre(a.pre, b.pre) < 0;
}

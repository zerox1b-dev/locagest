// Comparação de versões do LocaGest (maior.menor.compilação, com sufixo -beta opcional), só o suficiente para saber se
// uma versão é anterior a outra. Uma versão beta vale menos que a final de mesmo número (0.1.150-beta < 0.1.150).

function partes(versao) {
  const m = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/.exec(String(versao).trim());
  return m ? { numeros: [Number(m[1]), Number(m[2]), Number(m[3])], beta: m[4] !== undefined } : null;
}

/** true se `nova` é uma versão ANTERIOR a `atual`; versão ilegível nunca conta como anterior. */
export function ehMaisAntiga(nova, atual) {
  const a = partes(nova);
  const b = partes(atual);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a.numeros[i] !== b.numeros[i]) return a.numeros[i] < b.numeros[i];
  }
  return a.beta && !b.beta;
}

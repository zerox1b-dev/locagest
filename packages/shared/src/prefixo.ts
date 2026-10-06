/**
 * Código interno do produto: prefixo curto (2 a 5 letras/números) + número sequencial
 * por unidade (NOT01, NOT02...). Só para o sistema e a busca; não vai no contrato.
 */

export const PREFIXO_REGEX = /^[A-Z][A-Z0-9]{1,4}$/;

const PALAVRAS_IGNORADAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'COM', 'PARA', 'EM', 'A', 'O']);

const semAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Sugere um prefixo a partir do nome ("Notebook" -> "NOT"), sem repetir os já usados. */
export function sugerirPrefixo(nome: string, usados: ReadonlySet<string> = new Set()): string {
  const palavras = semAcentos(nome)
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((p) => p && !PALAVRAS_IGNORADAS.has(p));
  const letras = palavras.join('');
  if (letras === '') return '';

  const candidatos: string[] = [];
  const primeira = palavras[0] ?? '';
  candidatos.push(primeira.slice(0, 3));
  if (palavras.length > 1) {
    // Iniciais das palavras ("Martelo Demolidor" -> MD) e primeira palavra + inicial da segunda.
    candidatos.push(palavras.map((p) => p[0]).join('').slice(0, 4));
    candidatos.push(primeira.slice(0, 2) + (palavras[1]?.[0] ?? ''));
  }
  candidatos.push(letras.slice(0, 3), letras.slice(0, 4), letras.slice(0, 5));

  const valido = (c: string) => PREFIXO_REGEX.test(c) && !usados.has(c);
  const achado = candidatos.find(valido);
  if (achado) return achado;

  // Todos tomados: base de 3 letras com número no fim (NOT2, NOT3...).
  const base = (candidatos.find((c) => PREFIXO_REGEX.test(c)) ?? letras.slice(0, 3)).slice(0, 4);
  for (let n = 2; n < 100; n++) {
    const c = `${base}${n}`.slice(0, 5);
    if (valido(c)) return c;
  }
  return '';
}

/** Código interno de uma unidade: prefixo + número com pelo menos 2 dígitos. */
export function codigoDaUnidade(prefixo: string, numero: number): string {
  return `${prefixo}${String(numero).padStart(2, '0')}`;
}

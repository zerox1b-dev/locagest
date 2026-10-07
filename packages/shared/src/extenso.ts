/** Valor e data por extenso, para o texto dos contratos. */

const UNIDADES = [
  'zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze',
  'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove',
];
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CENTENAS = [
  '', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos',
  'novecentos',
];

/** 1 a 999 por extenso. */
function ate999(n: number): string {
  if (n === 100) return 'cem';
  const partes: string[] = [];
  const centena = Math.floor(n / 100);
  const resto = n % 100;
  if (centena > 0) partes.push(CENTENAS[centena]!);
  if (resto > 0) {
    if (resto < 20) partes.push(UNIDADES[resto]!);
    else {
      const unidade = resto % 10;
      partes.push(DEZENAS[Math.floor(resto / 10)]! + (unidade > 0 ? ` e ${UNIDADES[unidade]}` : ''));
    }
  }
  return partes.join(' e ');
}

/** Número inteiro de 0 a 999.999.999.999 por extenso ("mil e quinhentos", "dois milhões"). */
function inteiroPorExtenso(n: number): string {
  if (n === 0) return 'zero';
  const grupos = [
    { valor: Math.floor(n / 1_000_000_000) % 1000, singular: 'bilhão', plural: 'bilhões' },
    { valor: Math.floor(n / 1_000_000) % 1000, singular: 'milhão', plural: 'milhões' },
    { valor: Math.floor(n / 1000) % 1000, singular: 'mil', plural: 'mil' },
    { valor: n % 1000, singular: '', plural: '' },
  ].filter((g) => g.valor > 0);

  const textos = grupos.map((g) => {
    if (g.singular === 'mil' && g.valor === 1) return 'mil';
    const base = ate999(g.valor);
    if (!g.singular) return base;
    return `${base} ${g.valor === 1 ? g.singular : g.plural}`;
  });

  // "e" antes do último grupo só quando ele é menor que 100 ou uma centena redonda.
  const ultimo = grupos[grupos.length - 1]!.valor;
  const usaE = textos.length > 1 && (ultimo < 100 || ultimo % 100 === 0);
  if (textos.length === 1) return textos[0]!;
  return textos.slice(0, -1).join(' ') + (usaE ? ' e ' : ' ') + textos[textos.length - 1]!;
}

/** 150050 -> "mil e quinhentos reais e cinquenta centavos". */
export function valorPorExtenso(centavos: number): string {
  if (!Number.isInteger(centavos) || centavos < 0 || centavos >= 1e14) return '';
  const reais = Math.floor(centavos / 100);
  const cents = centavos % 100;

  const partes: string[] = [];
  if (reais > 0 || cents === 0) {
    const redondo = reais >= 1_000_000 && reais % 1_000_000 === 0;
    partes.push(`${inteiroPorExtenso(reais)} ${redondo ? 'de ' : ''}${reais === 1 ? 'real' : 'reais'}`);
  }
  if (cents > 0) partes.push(`${inteiroPorExtenso(cents)} ${cents === 1 ? 'centavo' : 'centavos'}`);
  return partes.join(' e ');
}

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro',
  'dezembro',
];

/** "2026-10-06" -> "6 de outubro de 2026" (dia 1 vira "1º"). */
export function dataPorExtenso(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const dia = Number(m[3]);
  const mes = MESES[Number(m[2]) - 1];
  if (!mes) return '';
  return `${dia === 1 ? '1º' : dia} de ${mes} de ${m[1]}`;
}

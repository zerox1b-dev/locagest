/** Valores monetários sempre em centavos (inteiro); aqui ficam só as conversões de/para texto. */

const formatadorReais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 123456 -> "R$ 1.234,56" */
export function formatarReais(centavos: number): string {
  return formatadorReais.format(centavos / 100).replace(/ /g, ' ');
}

/** 123456 -> "1.234,56" (para preencher um campo de edição). */
export function centavosParaCampo(centavos: number): string {
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    centavos / 100,
  );
}

/**
 * Lê o que a pessoa digitou ("1.234,56", "12,5", "12", "R$ 10,00") e devolve centavos.
 * Devolve null se o texto não for um valor válido (negativo, letras, mais de 2 casas).
 */
export function reaisParaCentavos(texto: string): number | null {
  const limpo = texto.replace(/R\$/gi, '').replace(/\s/g, '');
  if (limpo === '') return null;

  // Aceita "1.234,56" (padrão brasileiro) e "1234.56"/"1234" (sem milhar).
  let normalizado: string;
  if (limpo.includes(',')) {
    if (!/^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/.test(limpo)) return null;
    normalizado = limpo.replace(/\./g, '').replace(',', '.');
  } else {
    if (!/^\d+(\.\d{1,2})?$|^\d{1,3}(\.\d{3})+$/.test(limpo)) return null;
    // "1.234" sem vírgula é milhar; "12.5" é decimal.
    normalizado = /^\d{1,3}(\.\d{3})+$/.test(limpo) ? limpo.replace(/\./g, '') : limpo;
  }

  const [inteiro = '0', decimal = ''] = normalizado.split('.');
  const centavos = Number(inteiro) * 100 + Number(decimal.padEnd(2, '0'));
  return Number.isSafeInteger(centavos) ? centavos : null;
}

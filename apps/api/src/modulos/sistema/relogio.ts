/** Relógio injetável, para os testes controlarem "hoje". */
export type Relogio = () => Date;

export const relogioDoSistema: Relogio = () => new Date();

/** Data de hoje no fuso do servidor, como "AAAA-MM-DD". */
export function hojeIso(relogio: Relogio): string {
  const d = relogio();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

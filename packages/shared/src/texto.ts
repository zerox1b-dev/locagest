/** Minúsculas e sem acentos, para busca ("Máquina" encontra "maquina"). */
export function normalizarBusca(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

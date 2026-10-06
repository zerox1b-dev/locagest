import { z } from 'zod';

export interface Pagina<T> {
  itens: T[];
  total: number;
  pagina: number;
  porPagina: number;
}

export const POR_PAGINA_PADRAO = 20;
export const POR_PAGINA_MAXIMO = 100;

/** Parâmetros comuns de listagem: sempre paginada, com limite. */
export const paginacaoSchema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(POR_PAGINA_MAXIMO).default(POR_PAGINA_PADRAO),
});

import type { CategoriaDto } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export const CHAVE_CATEGORIAS = ['categorias'] as const;

export function useCategorias() {
  return useQuery({ queryKey: CHAVE_CATEGORIAS, queryFn: () => api<CategoriaDto[]>('/categorias') });
}

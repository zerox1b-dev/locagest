import type { InicioLayoutDto, InicioResumoDto, ItemLayoutInicio } from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

const CHAVE_LAYOUT = ['inicio', 'layout'] as const;

/** Números dos blocos da tela inicial (um só pedido para todos eles). */
export function useResumoInicio() {
  return useQuery({
    queryKey: ['inicio', 'resumo'],
    queryFn: () => api<InicioResumoDto>('/inicio/resumo'),
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}

export function useLayoutInicio() {
  return useQuery({ queryKey: CHAVE_LAYOUT, queryFn: () => api<InicioLayoutDto>('/inicio/layout'), staleTime: Infinity });
}

/** Salvar, restaurar e (administrador) definir o padrão do arranjo. A resposta já traz o arranjo em vigor. */
export function useAcoesDoLayout() {
  const cliente = useQueryClient();
  const aoTerminar = (dto: InicioLayoutDto) => cliente.setQueryData(CHAVE_LAYOUT, dto);
  return {
    salvar: useMutation({ mutationFn: (layout: ItemLayoutInicio[]) => api<InicioLayoutDto>('/inicio/layout', { metodo: 'PUT', corpo: layout }), onSuccess: aoTerminar }),
    restaurar: useMutation({ mutationFn: () => api<InicioLayoutDto>('/inicio/layout', { metodo: 'DELETE' }), onSuccess: aoTerminar }),
    salvarPadrao: useMutation({ mutationFn: (layout: ItemLayoutInicio[]) => api<InicioLayoutDto>('/inicio/layout-padrao', { metodo: 'PUT', corpo: layout }), onSuccess: aoTerminar }),
    restaurarPadrao: useMutation({ mutationFn: () => api<InicioLayoutDto>('/inicio/layout-padrao', { metodo: 'DELETE' }), onSuccess: aoTerminar }),
  };
}

/** Variação em relação ao mês anterior, em %; sem base de comparação (mês anterior zerado) devolve null. */
export function variacaoPercentual(atual: number, anterior: number): number | null {
  if (anterior <= 0) return null;
  return Math.round(((atual - anterior) / anterior) * 100);
}

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "2026-10" -> "out". */
export const mesCurto = (mes: string) => MESES_CURTOS[Number(mes.slice(5, 7)) - 1] ?? mes;
/** "2026-10" -> "outubro de 2026". */
export const mesPorExtenso = (mes: string) => `${MESES_LONGOS[Number(mes.slice(5, 7)) - 1] ?? mes} de ${mes.slice(0, 4)}`;

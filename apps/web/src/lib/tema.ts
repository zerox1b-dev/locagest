import { variaveisCss, type Aparencia, type AparenciaPublica } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from './api';

const CHAVE = 'locagest.aparencia';

/** Aplica cor, fonte e arredondamento nas variáveis (tokens) da raiz do documento; o resto do tema deriva delas. */
export function aplicarTema(a: Pick<Aparencia, 'corDestaque' | 'fonte' | 'arredondamento'>): void {
  const raiz = document.documentElement;
  for (const [variavel, valor] of Object.entries(variaveisCss(a))) raiz.style.setProperty(variavel, valor);
}

/** Guarda a última aparência neste navegador, para a próxima abertura já nascer com as cores certas (sem piscar o azul). */
export function guardarTema(a: Aparencia): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(a));
  } catch {
    // Sem armazenamento: a aparência chega do servidor logo depois.
  }
}

export function iniciarTema(): void {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (bruto) aplicarTema(JSON.parse(bruto) as Aparencia);
  } catch {
    // Valor guardado ilegível: vale o padrão até a aparência chegar do servidor.
  }
}

/** Busca a aparência escolhida (pública, vale até na tela de login) e a aplica na tela. */
export function useTemaDoSistema(): void {
  const { data } = useQuery({
    queryKey: ['aparencia'],
    queryFn: () => api<AparenciaPublica>('/aparencia'),
    staleTime: 5 * 60_000,
    retry: false,
  });
  useEffect(() => {
    if (!data) return;
    aplicarTema(data);
    guardarTema(data);
  }, [data]);
}

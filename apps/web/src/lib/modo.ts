import { useSyncExternalStore } from 'react';

/** Modo claro ou escuro. Escolha de cada pessoa, guardada neste navegador; sem escolha, segue o sistema operacional. */
export type Modo = 'claro' | 'escuro';

const CHAVE = 'locagest.modo';
const consultaEscuro = () => window.matchMedia('(prefers-color-scheme: dark)');

function lerEscolha(): Modo | null {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === 'claro' || v === 'escuro' ? v : null;
  } catch {
    return null;
  }
}

export const modoAtual = (): Modo => lerEscolha() ?? (consultaEscuro().matches ? 'escuro' : 'claro');

const ouvintes = new Set<() => void>();

function aplicar(): void {
  document.documentElement.classList.toggle('dark', modoAtual() === 'escuro');
  ouvintes.forEach((o) => o());
}

/** Aplica o modo ao abrir (antes de desenhar a tela) e acompanha o sistema enquanto a pessoa não escolheu. */
export function iniciarModo(): void {
  aplicar();
  consultaEscuro().addEventListener('change', () => lerEscolha() === null && aplicar());
}

export function escolherModo(modo: Modo): void {
  try {
    localStorage.setItem(CHAVE, modo);
  } catch {
    // Sem armazenamento: vale só até recarregar a página.
  }
  aplicar();
}

export function useModo(): Modo {
  return useSyncExternalStore(
    (aviso) => {
      ouvintes.add(aviso);
      return () => ouvintes.delete(aviso);
    },
    modoAtual,
  );
}

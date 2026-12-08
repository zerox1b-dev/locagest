import { useEffect } from 'react';

export function useAvisoSaidaNaoSalva(ativo: boolean): void {
  useEffect(() => {
    if (!ativo) return;
    const aoSair = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
      evento.returnValue = '';
    };
    window.addEventListener('beforeunload', aoSair);
    return () => window.removeEventListener('beforeunload', aoSair);
  }, [ativo]);
}

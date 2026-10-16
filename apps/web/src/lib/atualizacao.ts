import { useCallback, useEffect, useState } from 'react';
import { ponteDesktop, type EstadoAtualizacao } from '@/lib/desktop';

/** Estado da atualização do desktop, sempre em dia com o que o aplicativo avisa. `undefined` fora do desktop. */
export function useAtualizacao() {
  const ponte = ponteDesktop()?.atualizacao;
  const [estado, setEstado] = useState<EstadoAtualizacao | null>(null);

  useEffect(() => {
    if (!ponte) return;
    let ativo = true;
    void ponte.estado().then((e) => {
      if (ativo && e) setEstado(e);
    });
    const cancelar = ponte.aoMudar((e) => setEstado(e));
    return () => {
      ativo = false;
      cancelar();
    };
  }, [ponte]);

  const verificar = useCallback(async () => {
    const e = await ponte?.verificar();
    if (e) setEstado(e);
  }, [ponte]);
  const baixar = useCallback(async () => {
    const e = await ponte?.baixar();
    if (e) setEstado(e);
  }, [ponte]);
  const instalar = useCallback(() => ponte?.instalar(), [ponte]);

  return ponte ? { estado, verificar, baixar, instalar } : undefined;
}

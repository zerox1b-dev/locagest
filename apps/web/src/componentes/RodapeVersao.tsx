import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

interface Versao {
  versao: string;
  empresa: string;
}

function useVersao() {
  return useQuery({
    queryKey: ['versao'],
    queryFn: () => api<Versao>('/versao'),
    staleTime: Infinity,
    retry: false,
  });
}

/** Versões de teste do desktop levam o sufixo -beta (ex.: 0.1.130-beta). */
export function useEhBeta() {
  const { data } = useVersao();
  return Boolean(data && /-beta(.|$)/.test(data.versao));
}

/** Selo "beta" ao lado do nome do sistema, só nas versões de teste. */
export function SeloBeta({ className }: { className?: string }) {
  if (!useEhBeta()) return null;
  return (
    <span
      className={cn(
        'rounded-sm border border-warning/50 bg-warning-soft px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase leading-none tracking-wide text-foreground',
        className,
      )}
      title="Versão de teste (beta)"
    >
      beta
    </span>
  );
}

/** Versão do sistema e quem o desenvolveu; fica no rodapé de todas as telas e na tela de login. */
export function RodapeVersao({ className, linhaUnica }: { className?: string; linhaUnica?: boolean }) {
  const { data } = useVersao();
  if (!data) return null;
  return (
    <p className={cn('text-xs leading-snug text-muted-foreground', className)}>
      <span className="font-medium">LocaGest versão {data.versao}</span>
      {linhaUnica ? ' · ' : <br />}
      Desenvolvido por {data.empresa}
    </p>
  );
}

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

interface Versao {
  versao: string;
  empresa: string;
}

/** Versão do sistema e quem o desenvolveu; fica no rodapé de todas as telas e na tela de login. */
export function RodapeVersao({ className, linhaUnica }: { className?: string; linhaUnica?: boolean }) {
  const { data } = useQuery({
    queryKey: ['versao'],
    queryFn: () => api<Versao>('/versao'),
    staleTime: Infinity,
    retry: false,
  });
  if (!data) return null;
  return (
    <p className={cn('text-xs leading-snug text-muted-foreground', className)}>
      <span className="font-medium">LocaGest versão {data.versao}</span>
      {linhaUnica ? ' · ' : <br />}
      Desenvolvido por {data.empresa}
    </p>
  );
}

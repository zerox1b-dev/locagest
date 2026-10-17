import type { ReactNode } from 'react';
import { Carregando } from '@/componentes/Carregando';
import { cn } from '@/lib/utils';

/** Moldura de um bloco da tela inicial: título à esquerda, ação à direita e o conteúdo rolando por dentro se faltar espaço. */
export function Bloco({
  titulo,
  subtitulo,
  acao,
  className,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  acao?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={titulo} className={cn('flex h-full min-w-0 flex-col overflow-hidden rounded-2xl bg-card p-5 ring-1 ring-foreground/10', className)}>
      <header className="mb-3 flex items-baseline gap-2">
        <h2 className="text-sm font-semibold">{titulo}</h2>
        {subtitulo && <span className="text-xs text-muted-foreground">{subtitulo}</span>}
        {acao && <div className="ml-auto text-sm">{acao}</div>}
      </header>
      {/* A folga lateral deixa o realce dos itens (margem negativa) caber dentro da área que rola, sem barra horizontal. */}
      <div className="-mx-2 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2 [scrollbar-width:thin]">{children}</div>
    </section>
  );
}

/** Carregando, erro ou o conteúdo, igual em todos os blocos que dependem do resumo. */
export function EstadoDoBloco({ carregando, erro, children }: { carregando: boolean; erro?: Error | null; children: ReactNode }) {
  if (carregando) return <Carregando className="py-6" />;
  if (erro) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {erro.message}
      </p>
    );
  }
  return <>{children}</>;
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

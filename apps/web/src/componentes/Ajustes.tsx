import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Grupo de cartões de ajuste, com título (padrão do app Configurações do Windows). */
export function GrupoDeAjustes({ titulo, descricao, children, className }: { titulo?: string; descricao?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('mb-7', className)}>
      {titulo && (
        <div className="mb-2 px-0.5">
          <h3 className="text-sm font-semibold">{titulo}</h3>
          {descricao && <p className="text-xs text-muted-foreground">{descricao}</p>}
        </div>
      )}
      <div className="flex flex-col gap-0.5">{children}</div>
    </section>
  );
}

/**
 * Um ajuste por linha: ícone opcional, título e explicação à esquerda, controle alinhado à direita, na largura toda.
 * `coluna` empilha o controle abaixo do texto (campos largos, como e-mail ou endereço).
 */
export function LinhaDeAjuste({
  icone: Icone,
  titulo,
  descricao,
  erro,
  coluna,
  children,
  className,
  htmlFor,
}: {
  icone?: LucideIcon;
  titulo: string;
  descricao?: ReactNode;
  erro?: string;
  coluna?: boolean;
  children?: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn('rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-accent/40', className)}>
      <div className={cn('flex gap-4', coluna ? 'flex-col sm:flex-col' : 'flex-wrap items-center sm:flex-nowrap')}>
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          {Icone && <Icone className="size-5 shrink-0 text-muted-foreground" aria-hidden />}
          <div className="min-w-0">
            <label htmlFor={htmlFor} className="block text-sm leading-snug">
              {titulo}
            </label>
            {descricao && <p className="text-xs leading-snug text-muted-foreground">{descricao}</p>}
          </div>
        </div>
        {children && <div className={cn('flex shrink-0 items-center gap-6', coluna && 'w-full')}>{children}</div>}
      </div>
      {erro && (
        <p role="alert" className={cn('mt-1.5 text-xs text-destructive', Icone && 'pl-[2.125rem]')}>
          {erro}
        </p>
      )}
    </div>
  );
}

/** Texto de unidade ao lado de um campo numérico (dias, %). */
export const UnidadeDoAjuste = ({ children }: { children: ReactNode }) => <span className="w-9 text-sm text-muted-foreground">{children}</span>;

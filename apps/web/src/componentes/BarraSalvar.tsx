import type { ReactNode } from 'react';
import { FieldError } from '@/components/ui/field';
import { cn } from '@/lib/utils';

interface Props {
  /** Mensagem de erro do envio; tem prioridade sobre o resto do texto da esquerda. */
  erro?: string;
  /** Há alterações não salvas: mostra o aviso. Deixe de fora nos formulários que não acompanham isso. */
  alterado?: boolean;
  /** Texto da esquerda quando não há erro nem alteração (por exemplo, o total do orçamento). */
  resumo?: ReactNode;
  className?: string;
  /** Os botões (cancelar, salvar...), alinhados à direita. */
  children: ReactNode;
}

/**
 * Barra de ações que acompanha a rolagem e fica sempre à vista na base da área de conteúdo: o botão de salvar nunca some
 * no fim de uma página longa. É um cartão flutuante (contorno e sombra de menu), dentro da largura do conteúdo.
 */
export function BarraSalvar({ erro, alterado, resumo, className, children }: Props) {
  return (
    <div
      className={cn(
        'sticky bottom-4 z-10 mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border bg-popover px-4 py-3 shadow-[0_8px_24px_rgb(0_0_0/0.14)]',
        className,
      )}
    >
      <div className="min-w-0 text-sm" aria-live="polite">
        {erro ? (
          <FieldError role="alert">{erro}</FieldError>
        ) : alterado ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <span className="size-2 rounded-full bg-warning" aria-hidden />
            Alterações não salvas
            <span className="hidden text-xs sm:inline">(Ctrl+S salva)</span>
          </p>
        ) : (
          resumo
        )}
      </div>
      <div className="ml-auto flex gap-2">{children}</div>
    </div>
  );
}

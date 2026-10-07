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
 * Barra de ações fixa no rodapé da janela: o botão de salvar nunca fica lá no fim de uma página
 * longa. Vai dentro do container da página; as margens negativas casam com o espaçamento do `main`.
 */
export function BarraSalvar({ erro, alterado, resumo, className, children }: Props) {
  return (
    <div
      className={cn(
        'sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t bg-card/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8',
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

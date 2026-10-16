import { useEffect, useRef, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

interface Props extends Omit<ComponentProps<'input'>, 'type'> {
  /** Marcado só em parte (ex.: parte das linhas da página selecionada). */
  indeterminate?: boolean;
}

/** Caixa de seleção nativa, com a cor de destaque do tema. */
function Checkbox({ className, indeterminate = false, ...props }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      data-slot="checkbox"
      className={cn(
        'size-4 shrink-0 cursor-pointer rounded-[4px] accent-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export { Checkbox };

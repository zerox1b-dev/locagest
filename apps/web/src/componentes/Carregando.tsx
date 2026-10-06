import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Carregando({ tela = false, className }: { tela?: boolean; className?: string }) {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className={cn(
        'flex items-center justify-center text-muted-foreground',
        tela ? 'min-h-screen' : 'py-16',
        className,
      )}
    >
      <Loader2 className="size-5 animate-spin" />
    </div>
  );
}

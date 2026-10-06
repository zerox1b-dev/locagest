import { Package } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  produto: { id: number; nome: string; temFoto: boolean; atualizadoEm: string };
  className?: string;
}

/** Foto do produto, ou um ícone quando não há. O `v` renova o cache quando o produto muda. */
export function FotoProduto({ produto, className }: Props) {
  return (
    <div
      className={cn(
        'flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground',
        className,
      )}
    >
      {produto.temFoto ? (
        <img
          src={`/api/produtos/${produto.id}/foto?v=${encodeURIComponent(produto.atualizadoEm)}`}
          alt={`Foto de ${produto.nome}`}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <Package className="size-1/2" aria-hidden />
      )}
    </div>
  );
}

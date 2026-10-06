import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  pagina: number;
  porPagina: number;
  total: number;
  aoMudar(pagina: number): void;
}

export function Paginacao({ pagina, porPagina, total, aoMudar }: Props) {
  if (total === 0) return null;
  const ultima = Math.max(1, Math.ceil(total / porPagina));
  const de = (pagina - 1) * porPagina + 1;
  const ate = Math.min(total, pagina * porPagina);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-3 text-sm text-muted-foreground">
      <p className="tabular-nums">
        {de}–{ate} de {total}
      </p>
      {ultima > 1 && (
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={pagina <= 1} onClick={() => aoMudar(pagina - 1)}>
            <ChevronLeft />
            Anterior
          </Button>
          <span className="tabular-nums">
            {pagina} / {ultima}
          </span>
          <Button variant="outline" size="sm" disabled={pagina >= ultima} onClick={() => aoMudar(pagina + 1)}>
            Próxima
            <ChevronRight />
          </Button>
        </div>
      )}
    </div>
  );
}

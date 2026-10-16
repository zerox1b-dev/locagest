import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Seletor } from '@/componentes/Seletor';
import { cn } from '@/lib/utils';

interface Props {
  pagina: number;
  porPagina: number;
  total: number;
  aoMudar(pagina: number): void;
  /** Quando informado, mostra a escolha de itens por tela (ex.: 10, 50, 100). */
  opcoesPorPagina?: number[];
  aoMudarPorPagina?(porPagina: number): void;
  /** Acima da lista (mais à mão) ou abaixo dela, que é o padrão. */
  posicao?: 'topo' | 'rodape';
}

export function Paginacao({ pagina, porPagina, total, aoMudar, opcoesPorPagina, aoMudarPorPagina, posicao = 'rodape' }: Props) {
  if (total === 0) return null;
  const ultima = Math.max(1, Math.ceil(total / porPagina));
  const de = (pagina - 1) * porPagina + 1;
  const ate = Math.min(total, pagina * porPagina);

  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 px-1 text-sm text-muted-foreground', posicao === 'topo' ? 'pb-3' : 'pt-3')}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="tabular-nums">
          {de}–{ate} de {total}
        </p>
        {opcoesPorPagina && aoMudarPorPagina && (
          <div className="flex items-center gap-2">
            <span id="rotulo-por-pagina">Por tela</span>
            <Seletor
              className="w-20"
              valor={String(porPagina)}
              opcoes={opcoesPorPagina.map((n) => ({ value: String(n), label: String(n) }))}
              aoMudar={(v) => aoMudarPorPagina(Number(v))}
            />
          </div>
        )}
      </div>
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

import type { Pagina, ProdutoDisponivelDto } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Carregando } from '@/componentes/Carregando';
import { FotoProduto } from '@/componentes/produtos/FotoProduto';
import { PrecosTexto } from '@/componentes/produtos/Precos';
import { api } from '@/lib/api';
import { useAtraso } from '@/lib/hooks';

interface Props {
  aberto: boolean;
  aoFechar(): void;
  inicio: string;
  fim: string;
  /** Ao editar, o próprio orçamento não bloqueia a si mesmo. */
  ignorarOrcamentoId?: number;
  /** Ao editar um contrato, ele também não bloqueia a si mesmo. */
  ignorarContratoId?: number;
  jaAdicionados: Set<number>;
  aoAdicionar(produto: ProdutoDisponivelDto): void;
}

/** Lista os produtos com quantos estão livres no período escolhido. */
export function EscolherProduto({ aberto, aoFechar, inicio, fim, ignorarOrcamentoId, ignorarContratoId, jaAdicionados, aoAdicionar }: Props) {
  const [texto, setTexto] = useState('');
  const busca = useAtraso(texto);
  const consulta = new URLSearchParams({ inicio, fim, porPagina: '10' });
  if (busca) consulta.set('busca', busca);
  if (ignorarOrcamentoId) consulta.set('ignorarOrcamentoId', String(ignorarOrcamentoId));
  if (ignorarContratoId) consulta.set('ignorarContratoId', String(ignorarContratoId));

  const { data, isPending, error } = useQuery({
    queryKey: ['produtos-disponiveis', consulta.toString()],
    queryFn: () => api<Pagina<ProdutoDisponivelDto>>(`/orcamentos/produtos-disponiveis?${consulta}`),
    enabled: aberto && !!inicio && !!fim,
  });

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Adicionar produto</DialogTitle>
          <DialogDescription>A coluna "Livres" já desconta reservas e contratos no período escolhido.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            autoFocus
            type="search"
            aria-label="Buscar produto"
            placeholder="Nome, prefixo ou código"
            className="pl-8"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
        {isPending ? (
          <Carregando className="py-8" />
        ) : error ? (
          <p role="alert" className="text-sm text-destructive">
            {error.message}
          </p>
        ) : data.total === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">Nenhum produto encontrado.</p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto rounded-md border">
            {data.itens.map((p) => {
              const adicionado = jaAdicionados.has(p.id);
              return (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
                  <FotoProduto produto={p} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.nome}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{p.prefixo}</span>
                      {p.categoriaNome ? ` · ${p.categoriaNome}` : ''}
                    </p>
                  </div>
                  <div className="hidden sm:block">
                    <PrecosTexto precos={p.precos} />
                  </div>
                  <div className="w-16 text-right">
                    {p.disponivel > 0 ? (
                      <span className="text-sm font-semibold text-success tabular-nums">{p.disponivel}</span>
                    ) : (
                      <Badge variant="outline" className="border-danger/30 bg-danger-soft text-danger">
                        0
                      </Badge>
                    )}
                    <p className="text-[0.7rem] text-muted-foreground">livres</p>
                  </div>
                  <Button size="sm" variant="outline" disabled={adicionado || p.disponivel === 0} onClick={() => aoAdicionar(p)}>
                    {adicionado ? 'Adicionado' : (
                      <>
                        <Plus />
                        Adicionar
                      </>
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {data && data.total > data.itens.length && (
          <p className="text-xs text-muted-foreground">Mostrando {data.itens.length} de {data.total}. Digite para refinar a busca.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

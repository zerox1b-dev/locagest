import type { Pagina, UnidadeLivreDto } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search, Wand2, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Carregando } from '@/componentes/Carregando';
import { api } from '@/lib/api';
import { useAtraso } from '@/lib/hooks';
import { cn } from '@/lib/utils';

interface Props {
  produtoId: number;
  nome: string;
  quantidade: number;
  escolhidas: UnidadeLivreDto[];
  inicio: string;
  fim: string;
  /** Ao editar, as unidades do próprio contrato contam como livres. */
  ignorarContratoId?: number;
  erro?: string;
  aoMudar(unidades: UnidadeLivreDto[]): void;
}

const rotulo = (u: UnidadeLivreDto) => (u.patrimonio ? `${u.codigo} · patrimônio ${u.patrimonio}` : u.codigo);

/** Escolha das unidades específicas de um produto por unidade: o patrimônio delas vai no contrato. */
export function SeletorUnidades({ produtoId, nome, quantidade, escolhidas, inicio, fim, ignorarContratoId, erro, aoMudar }: Props) {
  const [aberto, setAberto] = useState(false);
  const [completando, setCompletando] = useState(false);
  const faltam = Number.isFinite(quantidade) ? Math.max(0, quantidade - escolhidas.length) : 0;
  const completo = Number.isFinite(quantidade) && quantidade >= 1 && escolhidas.length === quantidade;

  const consulta = (extra: Record<string, string> = {}) => {
    const q = new URLSearchParams({ produtoId: String(produtoId), inicio, fim, ...extra });
    if (ignorarContratoId) q.set('ignorarContratoId', String(ignorarContratoId));
    return q;
  };

  /** Pega as primeiras unidades livres que ainda não foram escolhidas. */
  async function completarAutomaticamente() {
    setCompletando(true);
    try {
      const r = await api<Pagina<UnidadeLivreDto>>(`/contratos/unidades-livres?${consulta({ porPagina: '500' })}`);
      const jaEscolhidas = new Set(escolhidas.map((u) => u.id));
      const novas = r.itens.filter((u) => !jaEscolhidas.has(u.id)).slice(0, faltam);
      if (novas.length < faltam) toast.error(`Só há ${novas.length + escolhidas.length} unidade${novas.length + escolhidas.length === 1 ? '' : 's'} livre${novas.length + escolhidas.length === 1 ? '' : 's'} neste período.`);
      aoMudar([...escolhidas, ...novas]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível buscar as unidades.');
    } finally {
      setCompletando(false);
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Unidades deste contrato</p>
        <span className={cn('text-xs tabular-nums', completo ? 'text-success' : 'text-warning')}>
          {escolhidas.length} de {Number.isFinite(quantidade) ? quantidade : 0} escolhida{escolhidas.length === 1 ? '' : 's'}
        </span>
      </div>
      {escolhidas.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {escolhidas.map((u) => (
            <li key={u.id} className="flex items-center gap-1 rounded-md border bg-muted/50 py-0.5 pr-0.5 pl-2 text-xs">
              <span className="font-mono">{u.codigo}</span>
              {u.patrimonio && <span className="text-muted-foreground">· {u.patrimonio}</span>}
              <Button type="button" variant="ghost" size="icon-xs" aria-label={`Tirar ${u.codigo}`} title="Tirar" onClick={() => aoMudar(escolhidas.filter((x) => x.id !== u.id))}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setAberto(true)}>
          Escolher unidades
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={faltam === 0 || completando} onClick={() => void completarAutomaticamente()}>
          {completando ? <Loader2 className="animate-spin" /> : <Wand2 />}
          Completar automaticamente
        </Button>
      </div>
      {erro && (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {erro}
        </p>
      )}

      {aberto && (
        <DialogoUnidades
          nome={nome}
          quantidade={quantidade}
          escolhidas={escolhidas}
          consulta={consulta}
          aoConfirmar={(u) => {
            aoMudar(u);
            setAberto(false);
          }}
          aoFechar={() => setAberto(false)}
        />
      )}
    </div>
  );
}

function DialogoUnidades({
  nome,
  quantidade,
  escolhidas,
  consulta,
  aoConfirmar,
  aoFechar,
}: {
  nome: string;
  quantidade: number;
  escolhidas: UnidadeLivreDto[];
  consulta(extra?: Record<string, string>): URLSearchParams;
  aoConfirmar(unidades: UnidadeLivreDto[]): void;
  aoFechar(): void;
}) {
  const [texto, setTexto] = useState('');
  const busca = useAtraso(texto);
  const [marcadas, setMarcadas] = useState<Map<number, UnidadeLivreDto>>(new Map(escolhidas.map((u) => [u.id, u])));
  const limite = Number.isFinite(quantidade) ? quantidade : 0;

  const q = consulta({ porPagina: '100' });
  if (busca) q.set('busca', busca);
  const { data, isPending, error } = useQuery({
    queryKey: ['unidades-livres', q.toString()],
    queryFn: () => api<Pagina<UnidadeLivreDto>>(`/contratos/unidades-livres?${q}`),
  });

  function alternar(u: UnidadeLivreDto) {
    setMarcadas((atual) => {
      const novo = new Map(atual);
      if (novo.has(u.id)) novo.delete(u.id);
      else if (novo.size < limite) novo.set(u.id, u);
      return novo;
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Unidades de {nome}</DialogTitle>
          <DialogDescription>Só aparecem as unidades ativas e livres no período. Escolha {limite}: o patrimônio delas vai no contrato.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input autoFocus type="search" aria-label="Buscar unidade" placeholder="Código ou patrimônio" className="pl-8" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        {isPending ? (
          <Carregando className="py-8" />
        ) : error ? (
          <p role="alert" className="text-sm text-destructive">
            {error.message}
          </p>
        ) : data.total === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">Nenhuma unidade livre encontrada neste período.</p>
        ) : (
          <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">
            {data.itens.map((u) => {
              const marcada = marcadas.has(u.id);
              const bloqueada = !marcada && marcadas.size >= limite;
              return (
                <li key={u.id}>
                  <label className={cn('flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/50', bloqueada && 'cursor-not-allowed opacity-50')}>
                    <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={marcada} disabled={bloqueada} onChange={() => alternar(u)} />
                    <span className="font-mono">{u.codigo}</span>
                    <span className="text-muted-foreground">{u.patrimonio ? `patrimônio ${u.patrimonio}` : 'sem patrimônio'}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {data && data.total > data.itens.length && <p className="text-xs text-muted-foreground">Mostrando {data.itens.length} de {data.total}. Digite para refinar a busca.</p>}
        <DialogFooter>
          <span className="mr-auto self-center text-sm text-muted-foreground tabular-nums">
            {marcadas.size} de {limite}
          </span>
          <Button type="button" variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => aoConfirmar([...marcadas.values()])}>
            Usar estas unidades
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

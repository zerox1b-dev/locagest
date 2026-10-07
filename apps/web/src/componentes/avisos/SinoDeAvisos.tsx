import { formatarDataIso, textoDoPrazo, type AvisoDto, type AvisosDto } from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Carregando } from '@/componentes/Carregando';
import { api } from '@/lib/api';
import { ESTILO_DA_FAIXA } from '@/lib/avisos';
import { cn } from '@/lib/utils';

/** Sino do topo: avisos de vencimento dos contratos ativos, com o contador de não lidos. */
export function SinoDeAvisos() {
  const qc = useQueryClient();
  const [aberto, setAberto] = useState(false);

  // O contador é barato: confere de minuto em minuto e quando a janela volta ao foco.
  const contagem = useQuery({
    queryKey: ['avisos-contagem'],
    queryFn: () => api<{ naoLidos: number }>('/avisos/contagem'),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const naoLidos = contagem.data?.naoLidos ?? 0;

  const lista = useQuery({
    queryKey: ['avisos'],
    queryFn: () => api<AvisosDto>('/avisos?limite=20'),
    enabled: aberto,
  });

  const atualizar = () => {
    void qc.invalidateQueries({ queryKey: ['avisos-contagem'] });
    void qc.invalidateQueries({ queryKey: ['avisos'] });
  };
  const marcarLido = useMutation({ mutationFn: (id: number) => api(`/avisos/${id}/lido`, { metodo: 'POST', corpo: {} }), onSuccess: atualizar });
  const marcarTodos = useMutation({ mutationFn: () => api('/avisos/lidos', { metodo: 'POST', corpo: {} }), onSuccess: atualizar });

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={naoLidos > 0 ? `Avisos de vencimento: ${naoLidos} não lido${naoLidos === 1 ? '' : 's'}` : 'Avisos de vencimento'}
            title="Avisos de vencimento"
          />
        }
      >
        <Bell />
        {naoLidos > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.65rem] leading-4 font-semibold text-white tabular-nums"
            aria-hidden
          >
            {naoLidos > 99 ? '99+' : naoLidos}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
          <p className="text-sm font-medium">Avisos de vencimento</p>
          {naoLidos > 0 && (
            <Button type="button" variant="ghost" size="xs" disabled={marcarTodos.isPending} onClick={() => marcarTodos.mutate()}>
              <CheckCheck />
              Marcar todos como lidos
            </Button>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto">
          {lista.isPending ? (
            <Carregando className="py-8" />
          ) : lista.error ? (
            <p role="alert" className="px-3 py-6 text-center text-sm text-destructive">
              {lista.error.message}
            </p>
          ) : lista.data.itens.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-8 text-center">
              <BellOff className="mb-2 size-6 text-muted-foreground" aria-hidden />
              <p className="text-sm font-medium">Nenhum aviso</p>
              <p className="mt-1 text-xs text-muted-foreground">Os contratos ativos avisam aqui quando o vencimento se aproxima.</p>
            </div>
          ) : (
            <ul className="divide-y">
              {lista.data.itens.map((a) => (
                <li key={a.id}>
                  <ItemDeAviso
                    aviso={a}
                    aoAbrir={() => {
                      if (!a.lido) marcarLido.mutate(a.id);
                      setAberto(false);
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t px-3 py-2">
          <Link to="/contratos?situacao=a_vencer" onClick={() => setAberto(false)} className="text-sm font-medium text-primary hover:underline">
            Ver contratos a vencer
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ItemDeAviso({ aviso: a, aoAbrir }: { aviso: AvisoDto; aoAbrir(): void }) {
  const estilo = ESTILO_DA_FAIXA[a.faixa];
  return (
    <Link to={`/contratos/${a.contratoId}`} onClick={aoAbrir} className={cn('flex items-start gap-3 px-3 py-2.5 text-sm hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none', a.lido && 'text-muted-foreground')}>
      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', a.lido ? 'bg-transparent ring-1 ring-border' : estilo.ponto)} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate', !a.lido && 'font-medium')}>
          <span className="font-mono">{a.contratoNumero}</span> · {a.clienteNome}
        </span>
        <span className={cn('block text-xs tabular-nums', a.lido ? 'text-muted-foreground' : estilo.texto)}>
          {textoDoPrazo(a.diasRestantes)} ({formatarDataIso(a.vencimentoEm)})
        </span>
      </span>
      {!a.lido && <span className="sr-only">Não lido</span>}
    </Link>
  );
}

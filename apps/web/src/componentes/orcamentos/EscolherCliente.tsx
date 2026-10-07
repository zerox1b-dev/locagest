import { formatarDocumento, type ClienteResumoDto, type Pagina } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Carregando } from '@/componentes/Carregando';
import { api } from '@/lib/api';
import { useAtraso } from '@/lib/hooks';

interface Props {
  aberto: boolean;
  aoFechar(): void;
  aoEscolher(cliente: ClienteResumoDto): void;
}

/** Busca o cliente pelo nome, CPF ou CNPJ; se não existe, leva para o cadastro. */
export function EscolherCliente({ aberto, aoFechar, aoEscolher }: Props) {
  const [texto, setTexto] = useState('');
  const busca = useAtraso(texto);
  const consulta = new URLSearchParams({ porPagina: '8', ordem: 'nome' });
  if (busca) consulta.set('busca', busca);

  const { data, isPending } = useQuery({
    queryKey: ['clientes-escolha', consulta.toString()],
    queryFn: () => api<Pagina<ClienteResumoDto>>(`/clientes?${consulta}`),
    enabled: aberto,
  });

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Escolher o cliente</DialogTitle>
          <DialogDescription>Busque pelo nome, CPF ou CNPJ.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            autoFocus
            type="search"
            aria-label="Buscar cliente"
            placeholder="Nome, CPF ou CNPJ"
            className="pl-8"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
        {isPending || !data ? (
          <Carregando className="py-8" />
        ) : data.total === 0 ? (
          <div className="rounded-lg border border-dashed px-4 py-8 text-center">
            <p className="text-sm font-medium">Nenhum cliente encontrado</p>
            <Button className="mt-3" size="sm" render={<Link to="/clientes/novo" />} nativeButton={false}>
              <Plus />
              Cadastrar novo cliente
            </Button>
          </div>
        ) : (
          <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">
            {data.itens.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  onClick={() => aoEscolher(c)}
                >
                  <span>
                    <span className="block text-sm font-medium">{c.nome}</span>
                    {c.nomeFantasia && <span className="block text-xs text-muted-foreground">{c.nomeFantasia}</span>}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{formatarDocumento(c.documento)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {data && data.total > data.itens.length && (
          <p className="text-xs text-muted-foreground">Mostrando {data.itens.length} de {data.total}. Digite mais para refinar.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

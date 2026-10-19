import {
  formatarDataIso,
  formatarReais,
  ROTULO_STATUS_ORCAMENTO,
  STATUS_ORCAMENTO,
  type OrcamentoResumoDto,
  type Pagina,
} from '@locagest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileText, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Carregando } from '@/componentes/Carregando';
import { Paginacao } from '@/componentes/Paginacao';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { BadgeStatus } from '@/componentes/orcamentos/BadgeStatus';
import { api } from '@/lib/api';
import { useAtraso } from '@/lib/hooks';

const POR_PAGINA = 20;
const TODOS = 'todos';

const OPCOES_ARQUIVO: OpcaoSeletor<string>[] = [
  { value: 'ativos', label: 'Não arquivados' },
  { value: 'arquivados', label: 'Arquivados' },
];

const OPCOES_STATUS: OpcaoSeletor<string>[] = [
  { value: TODOS, label: 'Todas as situações' },
  ...STATUS_ORCAMENTO.map((s) => ({ value: s, label: ROTULO_STATUS_ORCAMENTO[s] })),
];

export function ListaOrcamentos() {
  const [params, setParams] = useSearchParams();
  const navegar = useNavigate();

  const status = params.get('status') ?? TODOS;
  const arquivo = params.get('arquivo') === 'arquivados' ? 'arquivados' : 'ativos';
  const pagina = Math.max(1, Number(params.get('pagina')) || 1);

  // A busca pode ser um CPF: fica só na memória da tela, fora do endereço e do histórico do navegador.
  const [textoBusca, setTextoBusca] = useState('');
  const busca = useAtraso(textoBusca);

  function atualizar(mudancas: Record<string, string | null>, voltarParaPrimeira = true) {
    setParams(
      (atuais) => {
        const novos = new URLSearchParams(atuais);
        for (const [k, v] of Object.entries(mudancas)) {
          if (v === null || v === '') novos.delete(k);
          else novos.set(k, v);
        }
        if (voltarParaPrimeira) novos.delete('pagina');
        return novos;
      },
      { replace: true },
    );
  }

  useEffect(() => {
    setParams(
      (atuais) => {
        if (!atuais.has('pagina')) return atuais;
        const novos = new URLSearchParams(atuais);
        novos.delete('pagina');
        return novos;
      },
      { replace: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);

  const consulta = new URLSearchParams({ pagina: String(pagina), porPagina: String(POR_PAGINA) });
  if (busca) consulta.set('busca', busca);
  if (status !== TODOS) consulta.set('status', status);
  if (arquivo === 'arquivados') consulta.set('arquivo', arquivo);

  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['orcamentos', consulta.toString()],
    queryFn: () => api<Pagina<OrcamentoResumoDto>>(`/orcamentos?${consulta}`),
    placeholderData: keepPreviousData,
  });

  const filtrando = busca !== '' || status !== TODOS || arquivo === 'arquivados';

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold">Orçamentos</h1>
        </div>
        <Button render={<Link to="/orcamentos/novo" />} nativeButton={false}>
          <Plus />
          Novo orçamento
        </Button>
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_14rem_11rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar orçamentos"
            placeholder="Buscar por número, nome do cliente ou CPF/CNPJ"
            className="pl-8"
            value={textoBusca}
            onChange={(e) => setTextoBusca(e.target.value)}
          />
        </div>
        <Seletor valor={status} opcoes={OPCOES_STATUS} aoMudar={(v) => atualizar({ status: v === TODOS ? null : v })} />
        <Seletor valor={arquivo} opcoes={OPCOES_ARQUIVO} aoMudar={(v) => atualizar({ arquivo: v === 'ativos' ? null : v })} />
      </div>

      {isPending ? (
        <Carregando />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : data.total === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-14 text-center">
          <FileText className="mb-3 size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">{filtrando ? 'Nenhum orçamento encontrado' : 'Nenhum orçamento ainda'}</p>
          <Button className="mt-5" render={<Link to="/orcamentos/novo" />} nativeButton={false}>
            <Plus />
            Novo orçamento
          </Button>
        </div>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Número</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead className="hidden md:table-cell">Período</TableHead>
                  <TableHead className="hidden lg:table-cell">Válido até</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.itens.map((o) => (
                  <TableRow
                    key={o.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      if (!(e.target as HTMLElement).closest('a')) void navegar(`/orcamentos/${o.id}`);
                    }}
                  >
                    <TableCell>
                      <Link to={`/orcamentos/${o.id}`} className="font-mono text-sm font-medium hover:underline focus-visible:underline focus-visible:outline-none">
                        {o.numero}
                      </Link>
                    </TableCell>
                    <TableCell className="font-medium">{o.clienteNome}</TableCell>
                    <TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">
                      {formatarDataIso(o.inicioPrevisto)} a {formatarDataIso(o.fimPrevisto)}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground tabular-nums lg:table-cell">{formatarDataIso(o.validadeAte)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatarReais(o.totalCentavos)}</TableCell>
                    <TableCell>
                      <BadgeStatus status={o.status} />
                      {o.reserva.ativa && <p className="mt-1 text-xs text-muted-foreground">Reserva até {formatarDataIso(o.reserva.ate!)}</p>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Paginacao
            pagina={data.pagina}
            porPagina={data.porPagina}
            total={data.total}
            aoMudar={(n) => atualizar({ pagina: n === 1 ? null : String(n) }, false)}
          />
        </div>
      )}
    </div>
  );
}

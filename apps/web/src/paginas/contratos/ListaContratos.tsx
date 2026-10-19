import {
  formatarDataIso,
  formatarReais,
  ROTULO_STATUS_CONTRATO,
  STATUS_CONTRATO,
  type ContratoResumoDto,
  type Pagina,
} from '@locagest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, ScrollText, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Carregando } from '@/componentes/Carregando';
import { Paginacao } from '@/componentes/Paginacao';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { BadgeStatusContrato } from '@/componentes/contratos/BadgeStatusContrato';
import { api } from '@/lib/api';
import { prazoDoContrato, type TomDoPrazo } from '@/lib/contrato';
import { useAtraso } from '@/lib/hooks';
import { cn } from '@/lib/utils';

const POR_PAGINA = 20;
const TODOS = 'todos';
const VENCIDOS = 'vencidos';
const A_VENCER = 'a_vencer';
const JANELA_A_VENCER = 30;
const PERTO_DE_VENCER = 'perto_de_vencer';
const JANELA_PERTO_DE_VENCER = 7;

const OPCOES_ARQUIVO: OpcaoSeletor<string>[] = [
  { value: 'ativos', label: 'Não arquivados' },
  { value: 'arquivados', label: 'Arquivados' },
];

const OPCOES_SITUACAO: OpcaoSeletor<string>[] = [
  { value: TODOS, label: 'Todas as situações' },
  ...STATUS_CONTRATO.map((s) => ({ value: s, label: ROTULO_STATUS_CONTRATO[s] })),
  { value: A_VENCER, label: `Ativos a vencer (${JANELA_PERTO_DE_VENCER + 1} a ${JANELA_A_VENCER} dias)` },
  { value: PERTO_DE_VENCER, label: `Ativos perto de vencer (${JANELA_PERTO_DE_VENCER} dias ou menos)` },
  { value: VENCIDOS, label: 'Ativos vencidos' },
];

const COR_DO_PRAZO: Record<TomDoPrazo, string> = {
  normal: 'text-muted-foreground',
  aviso: 'font-medium text-warning',
  perigo: 'font-medium text-danger',
};

export function ListaContratos() {
  const [params, setParams] = useSearchParams();
  const navegar = useNavigate();

  const situacao = params.get('situacao') ?? TODOS;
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
  if (situacao === VENCIDOS) consulta.set('vencidos', 'true');
  else if (situacao === A_VENCER || situacao === PERTO_DE_VENCER) {
    // Ativos que vencem na janela, do mais urgente ao menos. "Perto de vencer" inclui os já vencidos;
    // "a vencer" começa onde ele termina, para o mesmo contrato não aparecer nos dois.
    consulta.set('venceEmDias', String(situacao === A_VENCER ? JANELA_A_VENCER : JANELA_PERTO_DE_VENCER));
    if (situacao === A_VENCER) consulta.set('venceDepoisDeDias', String(JANELA_PERTO_DE_VENCER));
    consulta.set('ordem', 'vencimento');
    consulta.set('direcao', 'asc');
  } else if (situacao !== TODOS) consulta.set('status', situacao);
  if (arquivo === 'arquivados') consulta.set('arquivo', arquivo);

  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['contratos', consulta.toString()],
    queryFn: () => api<Pagina<ContratoResumoDto>>(`/contratos?${consulta}`),
    placeholderData: keepPreviousData,
  });

  const filtrando = busca !== '' || situacao !== TODOS || arquivo === 'arquivados';

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold">Contratos</h1>
        </div>
        <Button render={<Link to="/contratos/novo" />} nativeButton={false}>
          <Plus />
          Novo contrato
        </Button>
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_14rem_11rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar contratos"
            placeholder="Buscar por número, nome do cliente ou CPF/CNPJ"
            className="pl-8"
            value={textoBusca}
            onChange={(e) => setTextoBusca(e.target.value)}
          />
        </div>
        <Seletor valor={situacao} opcoes={OPCOES_SITUACAO} aoMudar={(v) => atualizar({ situacao: v === TODOS ? null : v })} />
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
          <ScrollText className="mb-3 size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">{filtrando ? 'Nenhum contrato encontrado' : 'Nenhum contrato ainda'}</p>
          <Button className="mt-5" render={<Link to="/contratos/novo" />} nativeButton={false}>
            <Plus />
            Novo contrato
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
                  <TableHead className="hidden lg:table-cell">Prazo</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.itens.map((c) => {
                  const prazo = prazoDoContrato(c);
                  return (
                    <TableRow
                      key={c.id}
                      className="cursor-pointer"
                      onClick={(e) => {
                        if (!(e.target as HTMLElement).closest('a')) void navegar(`/contratos/${c.id}`);
                      }}
                    >
                      <TableCell>
                        <Link to={`/contratos/${c.id}`} className="font-mono text-sm font-medium hover:underline focus-visible:underline focus-visible:outline-none">
                          {c.numero}
                        </Link>
                        {c.orcamentoNumero && <p className="text-xs text-muted-foreground">de {c.orcamentoNumero}</p>}
                      </TableCell>
                      <TableCell className="font-medium">{c.clienteNome}</TableCell>
                      <TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">
                        {formatarDataIso(c.inicioEm)} a {formatarDataIso(c.vencimentoEm)}
                      </TableCell>
                      <TableCell className="hidden text-sm lg:table-cell">
                        {prazo ? <span className={cn('tabular-nums', COR_DO_PRAZO[prazo.tom])}>{prazo.texto}</span> : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatarReais(c.totalCentavos)}</TableCell>
                      <TableCell>
                        <BadgeStatusContrato status={c.status} />
                        {prazo && <p className={cn('mt-1 text-xs lg:hidden', COR_DO_PRAZO[prazo.tom])}>{prazo.texto}</p>}
                      </TableCell>
                    </TableRow>
                  );
                })}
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

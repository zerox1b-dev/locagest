import { formatarDocumento, formatarTelefone, type ClienteResumoDto, type Pagina } from '@locagest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Search, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Carregando } from '@/componentes/Carregando';
import { Paginacao } from '@/componentes/Paginacao';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { TipoClienteTexto } from '@/componentes/clientes/BadgeTipoCliente';
import { api } from '@/lib/api';
import { useAtraso } from '@/lib/hooks';

const POR_PAGINA = 20;
const TODOS = 'todos';

const OPCOES_TIPO: OpcaoSeletor<string>[] = [
  { value: TODOS, label: 'Todos os tipos' },
  { value: 'PF', label: 'Pessoa física' },
  { value: 'PJ', label: 'Pessoa jurídica' },
];
const OPCOES_SITUACAO: OpcaoSeletor<string>[] = [
  { value: 'ativos', label: 'Ativos' },
  { value: 'inativos', label: 'Inativos' },
  { value: 'todos', label: 'Todos' },
];

export function ListaClientes() {
  const [params, setParams] = useSearchParams();
  const navegar = useNavigate();

  const tipo = params.get('tipo') ?? TODOS;
  const situacao = params.get('situacao') ?? 'ativos';
  const direcao = params.get('direcao') === 'desc' ? 'desc' : 'asc';
  const pagina = Math.max(1, Number(params.get('pagina')) || 1);

  // A busca pode ser um CPF: fica só na memória da tela, fora do endereço (e do histórico do navegador).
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
    setParams((atuais) => {
      if (!atuais.has('pagina')) return atuais;
      const novos = new URLSearchParams(atuais);
      novos.delete('pagina');
      return novos;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);

  const consulta = new URLSearchParams({ pagina: String(pagina), porPagina: String(POR_PAGINA), situacao, direcao });
  if (busca) consulta.set('busca', busca);
  if (tipo !== TODOS) consulta.set('tipo', tipo);

  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['clientes', consulta.toString()],
    queryFn: () => api<Pagina<ClienteResumoDto>>(`/clientes?${consulta}`),
    placeholderData: keepPreviousData,
  });

  const filtrando = busca !== '' || tipo !== TODOS || situacao !== 'ativos';

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
          <p className="mt-1 text-sm text-muted-foreground">Busque pelo nome, CPF ou CNPJ. Cada cliente tem sua pasta com o histórico.</p>
        </div>
        <Button render={<Link to="/clientes/novo" />} nativeButton={false}>
          <Plus />
          Novo cliente
        </Button>
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_9rem]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar clientes"
            placeholder="Buscar por nome, nome fantasia, CPF ou CNPJ"
            className="pl-8"
            value={textoBusca}
            onChange={(e) => setTextoBusca(e.target.value)}
          />
        </div>
        <Seletor valor={tipo} opcoes={OPCOES_TIPO} aoMudar={(v) => atualizar({ tipo: v === TODOS ? null : v })} />
        <Seletor valor={situacao} opcoes={OPCOES_SITUACAO} aoMudar={(v) => atualizar({ situacao: v === 'ativos' ? null : v })} />
      </div>

      {isPending ? (
        <Carregando />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : data.total === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-14 text-center">
          <Users className="mb-3 size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">{filtrando ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado ainda'}</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {filtrando
              ? 'Tente outra busca ou limpe os filtros.'
              : 'Quando alguém quiser alugar, cadastre pelo CPF ou CNPJ. No CNPJ, os dados da empresa vêm sozinhos.'}
          </p>
          <Button className="mt-5" render={<Link to="/clientes/novo" />} nativeButton={false}>
            <Plus />
            {filtrando ? 'Cadastrar novo cliente' : 'Cadastrar o primeiro cliente'}
          </Button>
        </div>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => atualizar({ direcao: direcao === 'asc' ? 'desc' : null })}
                      className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      Cliente
                      {direcao === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
                    </button>
                  </TableHead>
                  <TableHead>CPF / CNPJ</TableHead>
                  <TableHead className="hidden md:table-cell">Tipo</TableHead>
                  <TableHead className="hidden lg:table-cell">Contato</TableHead>
                  <TableHead className="hidden xl:table-cell">Cidade</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.itens.map((c) => (
                  <TableRow
                    key={c.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      if (!(e.target as HTMLElement).closest('a')) void navegar(`/clientes/${c.id}`);
                    }}
                  >
                    <TableCell>
                      <Link to={`/clientes/${c.id}`} className="font-medium hover:underline focus-visible:underline focus-visible:outline-none">
                        {c.nome}
                      </Link>
                      {c.nomeFantasia && <p className="text-xs text-muted-foreground">{c.nomeFantasia}</p>}
                      {!c.ativo && (
                        <Badge variant="secondary" className="mt-1">
                          Inativo
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-sm tabular-nums">{formatarDocumento(c.documento)}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      <TipoClienteTexto tipo={c.tipo} />
                    </TableCell>
                    <TableCell className="hidden text-sm lg:table-cell">
                      {c.telefone ? <p className="tabular-nums">{formatarTelefone(c.telefone)}</p> : null}
                      {c.email && <p className="text-xs text-muted-foreground">{c.email}</p>}
                      {!c.telefone && !c.email && <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground xl:table-cell">
                      {c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ''}` : '—'}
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

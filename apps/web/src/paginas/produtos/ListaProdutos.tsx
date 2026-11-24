import type { Pagina, ProdutoDto } from '@locagest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, CalendarX2, Package, Plus, Search, Tags } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Carregando } from '@/componentes/Carregando';
import { Paginacao } from '@/componentes/Paginacao';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { SeletorPeriodo } from '@/componentes/SeletorData';
import { GerenciarCategorias } from '@/componentes/produtos/Categorias';
import { EstoqueTexto } from '@/componentes/produtos/EstoqueResumo';
import { FotoProduto } from '@/componentes/produtos/FotoProduto';
import { PrecosTexto } from '@/componentes/produtos/Precos';
import { api } from '@/lib/api';
import { useCategorias } from '@/lib/categorias';
import { useAtraso } from '@/lib/hooks';
import { usePode } from '@/lib/permissoes';

const POR_PAGINA = 20;
const TODAS = 'todas';

const OPCOES_CONTROLE: OpcaoSeletor<string>[] = [
  { value: TODAS, label: 'Todos os controles' },
  { value: 'unidade', label: 'Por unidade' },
  { value: 'quantidade', label: 'Por quantidade' },
];
const OPCOES_SITUACAO: OpcaoSeletor<string>[] = [
  { value: 'ativos', label: 'Ativos' },
  { value: 'inativos', label: 'Inativos' },
  { value: 'todos', label: 'Todos' },
];

type Ordem = 'nome' | 'codigo' | 'categoria';

export function ListaProdutos() {
  const podeCriar = usePode('produtos.criar');
  const [params, setParams] = useSearchParams();
  const navegar = useNavigate();
  const [categoriasAbertas, setCategoriasAbertas] = useState(false);

  const busca = params.get('busca') ?? '';
  const categoria = params.get('categoria') ?? TODAS;
  const controle = params.get('controle') ?? TODAS;
  const situacao = params.get('situacao') ?? 'ativos';
  const disponivelDe = params.get('disponivelDe') ?? '';
  const disponivelAte = params.get('disponivelAte') ?? '';
  const ordem = (params.get('ordem') ?? 'nome') as Ordem;
  const direcao = params.get('direcao') === 'desc' ? 'desc' : 'asc';
  const pagina = Math.max(1, Number(params.get('pagina')) || 1);

  // O campo de busca é local para digitar sem atraso; a URL (e a consulta) só muda depois.
  const [textoBusca, setTextoBusca] = useState(busca);
  const buscaAtrasada = useAtraso(textoBusca);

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
    if (buscaAtrasada !== busca) atualizar({ busca: buscaAtrasada || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buscaAtrasada]);

  const { data: categorias } = useCategorias();
  const opcoesCategoria: OpcaoSeletor<string>[] = [
    { value: TODAS, label: 'Todas as categorias' },
    ...(categorias ?? []).map((c) => ({ value: String(c.id), label: c.nome })),
  ];

  const consulta = new URLSearchParams({
    pagina: String(pagina),
    porPagina: String(POR_PAGINA),
    situacao,
    ordem,
    direcao,
  });
  if (busca) consulta.set('busca', busca);
  if (categoria !== TODAS) consulta.set('categoriaId', categoria);
  if (controle !== TODAS) consulta.set('controle', controle);
  if (disponivelDe) consulta.set('disponivelDe', disponivelDe);
  if (disponivelAte) consulta.set('disponivelAte', disponivelAte);

  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['produtos', consulta.toString()],
    queryFn: () => api<Pagina<ProdutoDto>>(`/produtos?${consulta}`),
    placeholderData: keepPreviousData,
  });

  const filtrando = busca !== '' || categoria !== TODAS || controle !== TODAS || situacao !== 'ativos' || !!disponivelDe || !!disponivelAte;

  function ordenarPor(coluna: Ordem) {
    atualizar({ ordem: coluna === 'nome' ? null : coluna, direcao: ordem === coluna && direcao === 'asc' ? 'desc' : null });
  }

  const cabecalho = (coluna: Ordem, rotulo: string) => (
    <button
      type="button"
      onClick={() => ordenarPor(coluna)}
      className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {rotulo}
      {ordem === coluna && (direcao === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />)}
    </button>
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold">Produtos</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setCategoriasAbertas(true)}>
            <Tags />
            Categorias
          </Button>
          {podeCriar && (
            <Button render={<Link to="/produtos/novo" />} nativeButton={false}>
              <Plus />
              Novo produto
            </Button>
          )}
        </div>
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_12rem_9rem]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar produtos"
            placeholder="Buscar por nome, prefixo, código ou patrimônio"
            className="pl-8"
            value={textoBusca}
            onChange={(e) => setTextoBusca(e.target.value)}
          />
        </div>
        <Seletor valor={categoria} opcoes={opcoesCategoria} aoMudar={(v) => atualizar({ categoria: v === TODAS ? null : v })} />
        <Seletor valor={controle} opcoes={OPCOES_CONTROLE} aoMudar={(v) => atualizar({ controle: v === TODAS ? null : v })} />
        <Seletor valor={situacao} opcoes={OPCOES_SITUACAO} aoMudar={(v) => atualizar({ situacao: v === 'ativos' ? null : v })} />
      </div>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Faixa de disponibilidade</p>
          <SeletorPeriodo
            id="faixa-disponibilidade"
            inicio={disponivelDe}
            fim={disponivelAte}
            aoMudar={(inicio, fim) => atualizar({ disponivelDe: inicio, disponivelAte: fim })}
          />
        </div>
        {(disponivelDe || disponivelAte) && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => atualizar({ disponivelDe: null, disponivelAte: null })}
          >
            <CalendarX2 />
            Limpar datas
          </Button>
        )}
      </div>

      {isPending ? (
        <Carregando />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : data.total === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-14 text-center">
          <Package className="mb-3 size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">{filtrando ? 'Nenhum produto encontrado' : 'Nenhum produto cadastrado ainda'}</p>
          {!filtrando && podeCriar && (
            <Button className="mt-5" render={<Link to="/produtos/novo" />} nativeButton={false}>
              <Plus />
              Cadastrar o primeiro produto
            </Button>
          )}
        </div>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{cabecalho('nome', 'Produto')}</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    {cabecalho('codigo', 'Prefixo')}
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">
                    {cabecalho('categoria', 'Categoria')}
                  </TableHead>
                  <TableHead className="hidden md:table-cell">Controle</TableHead>
                  <TableHead title="Disponíveis no estoque, de um total cadastrado">Estoque</TableHead>
                  <TableHead className="hidden xl:table-cell">Preços</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.itens.map((p) => (
                  <TableRow
                    key={p.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      if (!(e.target as HTMLElement).closest('a')) void navegar(`/produtos/${p.id}`);
                    }}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <FotoProduto produto={p} />
                        <div className="min-w-0">
                          <Link to={`/produtos/${p.id}`} className="font-medium hover:underline focus-visible:underline focus-visible:outline-none">
                            {p.nome}
                          </Link>
                          {p.marca && <p className="text-xs text-muted-foreground">{p.marca}</p>}
                          <p className="text-xs text-muted-foreground sm:hidden">{p.prefixo}</p>
                          {!p.ativo && (
                            <Badge variant="secondary" className="mt-1">
                              Inativo
                            </Badge>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden font-mono text-sm sm:table-cell">{p.prefixo}</TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">{p.categoriaNome ?? '—'}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      {p.controle === 'unidade' ? 'Por unidade' : 'Por quantidade'}
                      {p.patrimoniado && <p className="text-xs text-muted-foreground">Patrimoniado</p>}
                    </TableCell>
                    <TableCell>
                      {p.disponivelNaFaixa !== undefined ? (
                        <div className="leading-tight">
                          <span className={p.disponivelNaFaixa === 0 ? 'font-medium text-destructive' : 'font-medium tabular-nums'}>
                            Disponível: {p.disponivelNaFaixa}
                          </span>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {p.estoque.ativas} ativo{p.estoque.ativas === 1 ? '' : 's'} no estoque
                          </p>
                        </div>
                      ) : (
                        <EstoqueTexto estoque={p.estoque} />
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm xl:table-cell">
                      <PrecosTexto precos={p.precos} />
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

      <GerenciarCategorias aberto={categoriasAbertas} aoFechar={() => setCategoriasAbertas(false)} />
    </div>
  );
}

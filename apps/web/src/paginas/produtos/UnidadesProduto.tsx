import {
  criarUnidadesSchema,
  editarUnidadeSchema,
  ESTADOS_UNIDADE,
  ROTULO_ESTADO,
  type EstadoUnidade,
  type ExclusaoUnidadesDto,
  type Pagina,
  type ProdutoDto,
  type UnidadeDto,
} from '@locagest/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Campo } from '@/componentes/Campo';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { Paginacao } from '@/componentes/Paginacao';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { BadgeEstado } from '@/componentes/produtos/BadgeEstado';
import { api, ApiError } from '@/lib/api';
import { useAtraso } from '@/lib/hooks';
import { enterNaoEnviaFormulario } from '@/lib/formulario';
import { usePode } from '@/lib/permissoes';

const POR_PAGINA = 15;
const TODOS = 'todos';

const OPCOES_FILTRO: OpcaoSeletor<string>[] = [
  { value: TODOS, label: 'Todos os estados' },
  ...ESTADOS_UNIDADE.map((e) => ({ value: e, label: ROTULO_ESTADO[e] })),
];
const OPCOES_ESTADO: OpcaoSeletor<EstadoUnidade>[] = ESTADOS_UNIDADE.map((e) => ({ value: e, label: ROTULO_ESTADO[e] }));

const mensagem = (e: unknown) => (e instanceof ApiError ? e.message : 'Não foi possível salvar. Tente novamente.');

function useAposMudarUnidades(produtoId: number) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['unidades', produtoId] });
    void qc.invalidateQueries({ queryKey: ['produto', String(produtoId)] });
    void qc.invalidateQueries({ queryKey: ['produtos'] });
  };
}

export function UnidadesProduto({ produto }: { produto: ProdutoDto }) {
  const podeEditar = usePode('produtos.editar');
  const [textoBusca, setTextoBusca] = useState('');
  const busca = useAtraso(textoBusca);
  const [estado, setEstado] = useState(TODOS);
  const [pagina, setPagina] = useState(1);
  const [adicionando, setAdicionando] = useState(false);
  const [editando, setEditando] = useState<UnidadeDto | null>(null);
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set());
  const [todasDoFiltro, setTodasDoFiltro] = useState(false);
  const [confirmandoLote, setConfirmandoLote] = useState(false);
  const aposMudar = useAposMudarUnidades(produto.id);

  const limparSelecao = () => {
    setMarcadas(new Set());
    setTodasDoFiltro(false);
  };

  const consulta = new URLSearchParams({ pagina: String(pagina), porPagina: String(POR_PAGINA) });
  if (busca) consulta.set('busca', busca);
  if (estado !== TODOS) consulta.set('estado', estado);

  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['unidades', produto.id, consulta.toString()],
    queryFn: () => api<Pagina<UnidadeDto>>(`/produtos/${produto.id}/unidades?${consulta}`),
    placeholderData: keepPreviousData,
  });

  const semNenhuma = data?.total === 0 && !busca && estado === TODOS;

  const idsDaPagina = data?.itens.map((u) => u.id) ?? [];
  const paginaMarcada = idsDaPagina.length > 0 && idsDaPagina.every((id) => marcadas.has(id));
  const algumaMarcada = idsDaPagina.some((id) => marcadas.has(id));
  const quantasMarcadas = todasDoFiltro ? (data?.total ?? 0) : marcadas.size;

  function alternarPagina(marcar: boolean) {
    setTodasDoFiltro(false);
    setMarcadas((atuais) => {
      const novas = new Set(atuais);
      for (const id of idsDaPagina) {
        if (marcar) novas.add(id);
        else novas.delete(id);
      }
      return novas;
    });
  }

  function alternarUma(id: number, marcar: boolean) {
    setTodasDoFiltro(false);
    setMarcadas((atuais) => {
      const novas = new Set(atuais);
      if (marcar) novas.add(id);
      else novas.delete(id);
      return novas;
    });
  }

  const excluirLote = useMutation({
    mutationFn: () =>
      api<ExclusaoUnidadesDto>(`/produtos/${produto.id}/unidades/excluir`, {
        corpo: todasDoFiltro ? { filtro: { ...(busca ? { busca } : {}), ...(estado !== TODOS ? { estado } : {}) } } : { ids: [...marcadas] },
      }),
    onSuccess: (r) => {
      aposMudar();
      limparSelecao();
      setConfirmandoLote(false);
      if (r.excluidas > 0) toast.success(`${r.excluidas === 1 ? 'Unidade excluída' : `${r.excluidas} unidades excluídas`}.`);
      if (r.vinculadas.length > 0) {
        const lista = r.vinculadas.length > 6 ? `${r.vinculadas.slice(0, 6).join(', ')} e mais ${r.vinculadas.length - 6}` : r.vinculadas.join(', ');
        toast.warning(
          `${r.vinculadas.length === 1 ? 'Uma unidade não foi excluída' : `${r.vinculadas.length} unidades não foram excluídas`} porque ${r.vinculadas.length === 1 ? 'está' : 'estão'} em contrato: ${lista}. Dê baixa nela${r.vinculadas.length === 1 ? '' : 's'}.`,
        );
      }
    },
    onError: (e) => {
      setConfirmandoLote(false);
      toast.error(mensagem(e));
    },
  });

  return (
    <section aria-labelledby="titulo-unidades">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-unidades" className="text-lg font-semibold tracking-tight">
          Unidades
        </h2>
        {podeEditar && (
          <Button onClick={() => setAdicionando(true)}>
            <Plus />
            Adicionar unidades
          </Button>
        )}
      </div>

      {!semNenhuma && (
        <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_12rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              aria-label="Buscar unidade"
              placeholder="Buscar por código ou patrimônio"
              className="pl-8"
              value={textoBusca}
              onChange={(e) => {
                setTextoBusca(e.target.value);
                setPagina(1);
                limparSelecao();
              }}
            />
          </div>
          <Seletor
            valor={estado}
            opcoes={OPCOES_FILTRO}
            aoMudar={(v) => {
              setEstado(v);
              setPagina(1);
              limparSelecao();
            }}
          />
        </div>
      )}

      {isPending ? (
        <Carregando />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : semNenhuma ? (
        <div className="rounded-lg border border-dashed bg-card px-6 py-10 text-center">
          <p className="font-medium">Nenhuma unidade cadastrada</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Cada equipamento físico entra como uma unidade e recebe um código ({produto.prefixo}01, {produto.prefixo}02...).
            {produto.patrimoniado ? ' Como o produto é patrimoniado, informe o patrimônio de cada uma.' : ''}
          </p>
        </div>
      ) : data.total === 0 ? (
        <p className="rounded-lg border bg-card px-4 py-8 text-center text-sm text-muted-foreground">Nenhuma unidade encontrada.</p>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          {quantasMarcadas > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm" role="status">
              <p>
                <span className="font-medium tabular-nums">{quantasMarcadas}</span> {quantasMarcadas === 1 ? 'unidade selecionada' : 'unidades selecionadas'}
                {!todasDoFiltro && paginaMarcada && data.total > idsDaPagina.length && (
                  <>
                    {' · '}
                    <button type="button" className="font-medium text-primary hover:underline" onClick={() => setTodasDoFiltro(true)}>
                      Selecionar as {data.total} do filtro
                    </button>
                  </>
                )}
              </p>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={limparSelecao}>
                  Limpar seleção
                </Button>
                {podeEditar && (
                  <Button variant="danger" size="sm" onClick={() => setConfirmandoLote(true)}>
                    <Trash2 />
                    Excluir
                  </Button>
                )}
              </div>
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Selecionar todas as unidades desta página"
                      checked={paginaMarcada || todasDoFiltro}
                      indeterminate={algumaMarcada && !paginaMarcada && !todasDoFiltro}
                      onChange={(e) => (e.target.checked ? alternarPagina(true) : limparSelecao())}
                    />
                  </TableHead>
                  <TableHead>Código</TableHead>
                  <TableHead>Patrimônio</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="hidden md:table-cell">Observações</TableHead>
                  <TableHead className="w-16 text-right">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.itens.map((u) => (
                  <TableRow key={u.id} data-state={todasDoFiltro || marcadas.has(u.id) ? 'selected' : undefined}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Selecionar ${u.codigo}`}
                        checked={todasDoFiltro || marcadas.has(u.id)}
                        disabled={todasDoFiltro}
                        onChange={(e) => alternarUma(u.id, e.target.checked)}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-sm font-medium">{u.codigo}</TableCell>
                    <TableCell>{u.patrimonio ?? <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell>
                      <BadgeEstado estado={u.estado} />
                    </TableCell>
                    <TableCell className="hidden max-w-xs truncate text-muted-foreground md:table-cell">{u.observacoes ?? '—'}</TableCell>
                    <TableCell className="text-right">
                      {podeEditar && (
                        <Button variant="ghost" size="icon-sm" aria-label={`Editar ${u.codigo}`} title="Editar" onClick={() => setEditando(u)}>
                          <Pencil />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Paginacao pagina={data.pagina} porPagina={data.porPagina} total={data.total} aoMudar={setPagina} />
        </div>
      )}

      <Confirmar
        aberto={confirmandoLote}
        titulo={`Excluir ${quantasMarcadas === 1 ? 'a unidade selecionada' : `${quantasMarcadas} unidades`}?`}
        descricao="As unidades somem do inventário. As que estão em contrato não são excluídas: para essas, dê baixa."
        rotuloConfirmar="Excluir"
        enviando={excluirLote.isPending}
        aoConfirmar={() => excluirLote.mutate()}
        aoFechar={() => setConfirmandoLote(false)}
      />
      <AdicionarUnidades produto={produto} aberto={adicionando} aoFechar={() => setAdicionando(false)} />
      <EditarUnidade produto={produto} unidade={editando} aoFechar={() => setEditando(null)} />
    </section>
  );
}

function AdicionarUnidades({ produto, aberto, aoFechar }: { produto: ProdutoDto; aberto: boolean; aoFechar(): void }) {
  const aposMudar = useAposMudarUnidades(produto.id);
  const [quantidade, setQuantidade] = useState('1');
  const [patrimonios, setPatrimonios] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [erro, setErro] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});

  const listaPatrimonios = patrimonios
    .split(/[\n,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const criar = useMutation({
    mutationFn: (corpo: unknown) => api<UnidadeDto[]>(`/produtos/${produto.id}/unidades`, { corpo }),
    onSuccess: (criadas) => {
      aposMudar();
      const faixa = criadas.length === 1 ? criadas[0]!.codigo : `${criadas[0]!.codigo} a ${criadas[criadas.length - 1]!.codigo}`;
      toast.success(`${criadas.length === 1 ? 'Unidade criada' : `${criadas.length} unidades criadas`}: ${faixa}.`);
      reiniciar();
      aoFechar();
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(e.message);
      } else setErro(mensagem(e));
    },
  });

  function reiniciar() {
    setQuantidade('1');
    setPatrimonios('');
    setObservacoes('');
    setErro('');
    setCampos({});
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const n = produto.patrimoniado ? listaPatrimonios.length : Number(quantidade);
    if (!Number.isInteger(n) || n < 1) {
      return setErro(produto.patrimoniado ? 'Informe ao menos um patrimônio.' : 'Informe a quantidade de unidades.');
    }
    const unidades = produto.patrimoniado
      ? listaPatrimonios.map((p) => ({ patrimonio: p, observacoes }))
      : Array.from({ length: n }, () => ({ patrimonio: null, observacoes }));
    const r = criarUnidadesSchema.safeParse({ unidades });
    if (!r.success) return setErro(r.error.issues[0]!.message);
    setErro('');
    setCampos({});
    criar.mutate(r.data);
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        if (!o) {
          reiniciar();
          aoFechar();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar unidades</DialogTitle>
        </DialogHeader>
        <form onSubmit={enviar} noValidate>
          <FieldGroup>
            {produto.patrimoniado ? (
              <Campo
                id="patrimonios"
                rotulo="Patrimônios"
                erro={campos.patrimonio}
                dica={listaPatrimonios.length === 0 ? 'Um por linha.' : `${listaPatrimonios.length} unidade${listaPatrimonios.length === 1 ? '' : 's'}`}
              >
                <Textarea id="patrimonios" rows={5} autoFocus value={patrimonios} onChange={(e) => setPatrimonios(e.target.value)} aria-invalid={!!campos.patrimonio} />
              </Campo>
            ) : (
              <Campo id="qtd-unidades" rotulo="Quantidade de unidades">
                <Input
                  id="qtd-unidades"
                  type="number"
                  min={1}
                  max={200}
                  inputMode="numeric"
                  autoFocus
                  className="max-w-32 tabular-nums"
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                />
              </Campo>
            )}
            <Campo id="obs-unidades" rotulo="Observações (opcional)">
              <Input id="obs-unidades" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
            </Campo>
            {erro && <FieldError role="alert">{erro}</FieldError>}
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => { reiniciar(); aoFechar(); }}>
              Cancelar
            </Button>
            <Button type="submit" disabled={criar.isPending}>
              {criar.isPending && <Loader2 className="animate-spin" />}
              Adicionar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditarUnidade({ produto, unidade, aoFechar }: { produto: ProdutoDto; unidade: UnidadeDto | null; aoFechar(): void }) {
  return (
    <Dialog open={unidade !== null} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent>{unidade && <ConteudoEditar key={unidade.id} produto={produto} unidade={unidade} aoFechar={aoFechar} />}</DialogContent>
    </Dialog>
  );
}

function ConteudoEditar({ produto, unidade, aoFechar }: { produto: ProdutoDto; unidade: UnidadeDto; aoFechar(): void }) {
  const aposMudar = useAposMudarUnidades(produto.id);
  const [patrimonio, setPatrimonio] = useState(unidade.patrimonio ?? '');
  const [estado, setEstado] = useState<EstadoUnidade>(unidade.estado);
  const [observacoes, setObservacoes] = useState(unidade.observacoes ?? '');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [confirmando, setConfirmando] = useState(false);

  const salvar = useMutation({
    mutationFn: (corpo: unknown) => api<UnidadeDto>(`/unidades/${unidade.id}`, { metodo: 'PUT', corpo }),
    onSuccess: () => {
      aposMudar();
      toast.success('Unidade atualizada.');
      aoFechar();
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(Object.keys(e.campos).length === 0 ? e.message : '');
      } else setErro(mensagem(e));
    },
  });

  const excluir = useMutation({
    mutationFn: () => api(`/unidades/${unidade.id}`, { metodo: 'DELETE' }),
    onSuccess: () => {
      aposMudar();
      toast.success(`Unidade ${unidade.codigo} excluída.`);
      aoFechar();
    },
    onError: (e) => {
      setConfirmando(false);
      setErro(mensagem(e));
    },
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    const r = editarUnidadeSchema.safeParse({ patrimonio, estado, observacoes });
    if (!r.success) {
      const problemas: Record<string, string> = {};
      for (const i of r.error.issues) problemas[String(i.path[0])] ??= i.message;
      return setCampos(problemas);
    }
    if (produto.patrimoniado && !r.data.patrimonio) {
      return setCampos({ patrimonio: 'Produto patrimoniado: informe o patrimônio.' });
    }
    setCampos({});
    setErro('');
    salvar.mutate(r.data);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          Unidade <span className="font-mono">{unidade.codigo}</span>
        </DialogTitle>
        <DialogDescription>{produto.nome}</DialogDescription>
      </DialogHeader>
      <form onSubmit={enviar} onKeyDown={enterNaoEnviaFormulario} noValidate>
        <FieldGroup>
          <Campo
            id="un-patrimonio"
            rotulo={produto.patrimoniado ? 'Patrimônio' : 'Patrimônio (opcional)'}
            erro={campos.patrimonio}
          >
            <Input id="un-patrimonio" autoFocus value={patrimonio} onChange={(e) => setPatrimonio(e.target.value)} aria-invalid={!!campos.patrimonio} />
          </Campo>
          <Campo
            id="un-estado"
            rotulo="Estado"
          >
            <Seletor id="un-estado" valor={estado} opcoes={OPCOES_ESTADO} aoMudar={(v) => setEstado(v)} />
          </Campo>
          <Campo id="un-obs" rotulo="Observações" erro={campos.observacoes}>
            <Textarea id="un-obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
          </Campo>
          {erro && <FieldError role="alert">{erro}</FieldError>}
        </FieldGroup>
        <DialogFooter className="mt-4 sm:justify-between">
          <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmando(true)}>
            Excluir unidade
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvar.isPending}>
              {salvar.isPending && <Loader2 className="animate-spin" />}
              Salvar
            </Button>
          </div>
        </DialogFooter>
      </form>
      <Confirmar
        aberto={confirmando}
        titulo={`Excluir ${unidade.codigo}?`}
        descricao="A unidade some do inventário. Se ela já esteve em orçamento ou contrato, o sistema não deixa excluir: nesse caso, dê baixa."
        rotuloConfirmar="Excluir"
        enviando={excluir.isPending}
        aoConfirmar={() => excluir.mutate()}
        aoFechar={() => setConfirmando(false)}
      />
    </>
  );
}

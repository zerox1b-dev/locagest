import {
  comporPeriodo,
  formatarDataIso,
  formatarDocumento,
  formatarReais,
  salvarOrcamentoSchema,
  totaisDoOrcamento,
  type ClienteResumoDto,
  type OrcamentoDto,
  type ProdutoDisponivelDto,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, FileText, Loader2, Plus, Save, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Campo } from '@/componentes/Campo';
import { CampoDinheiro } from '@/componentes/CampoDinheiro';
import { Carregando } from '@/componentes/Carregando';
import { SeletorData, SeletorPeriodo } from '@/componentes/SeletorData';
import { BadgeStatus } from '@/componentes/orcamentos/BadgeStatus';
import { CartaoItem } from '@/componentes/orcamentos/CartaoItem';
import { EscolherCliente } from '@/componentes/orcamentos/EscolherCliente';
import { EscolherProduto } from '@/componentes/orcamentos/EscolherProduto';
import { api, ApiError } from '@/lib/api';
import {
  composicaoAutomatica,
  composicaoDePeriodos,
  composicaoInicial,
  periodosParaEnvio,
  recalcularQuantidades,
  type ItemForm,
} from '@/lib/orcamento';

interface Padroes {
  hoje: string;
  validadeAte: string;
  reservaDias: number;
}

export function FormOrcamento() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const clienteIdUrl = params.get('clienteId');

  const padroes = useQuery({ queryKey: ['orcamentos-padroes'], queryFn: () => api<Padroes>('/orcamentos/padroes'), staleTime: 60_000 });
  const orcamento = useQuery({
    queryKey: ['orcamento', id],
    queryFn: () => api<OrcamentoDto>(`/orcamentos/${id}`),
    enabled: id !== undefined,
  });
  const clienteInicial = useQuery({
    queryKey: ['cliente', clienteIdUrl],
    queryFn: () => api<ClienteResumoDto>(`/clientes/${clienteIdUrl}`),
    enabled: id === undefined && clienteIdUrl !== null,
  });

  if (padroes.isPending || (id !== undefined && orcamento.isPending) || (clienteIdUrl !== null && id === undefined && clienteInicial.isPending)) {
    return <Carregando />;
  }
  const erro = padroes.error ?? orcamento.error;
  if (erro || !padroes.data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {erro?.message ?? 'Não foi possível carregar.'}
      </p>
    );
  }
  return <Formulario key={orcamento.data?.id ?? 'novo'} orcamento={orcamento.data} padroes={padroes.data} clienteInicial={clienteInicial.data ?? null} />;
}

function Formulario({ orcamento, padroes, clienteInicial }: { orcamento?: OrcamentoDto; padroes: Padroes; clienteInicial: ClienteResumoDto | null }) {
  const editando = orcamento !== undefined;
  const navegar = useNavigate();
  const qc = useQueryClient();
  const proximaChave = useRef(1);

  const [cliente, setCliente] = useState<ClienteResumoDto | null>(orcamento?.cliente ?? clienteInicial);
  const [validadeAte, setValidadeAte] = useState(orcamento?.validadeAte ?? padroes.validadeAte);
  const [inicio, setInicio] = useState(orcamento?.inicioPrevisto ?? '');
  const [fim, setFim] = useState(orcamento?.fimPrevisto ?? '');
  const [observacoes, setObservacoes] = useState(orcamento?.observacoes ?? '');
  const [desconto, setDesconto] = useState<number | null>(orcamento && orcamento.descontoCentavos > 0 ? orcamento.descontoCentavos : null);
  const [itens, setItens] = useState<ItemForm[]>(() =>
    (orcamento?.itens ?? []).map((i) => {
      const composicao = composicaoDePeriodos(i.periodos);
      const auto = composicaoAutomatica(orcamento!.inicioPrevisto, orcamento!.fimPrevisto);
      return {
        chave: proximaChave.current++,
        produtoId: i.produtoId,
        nome: i.produtoNome,
        prefixo: i.produtoPrefixo,
        quantidade: i.quantidade,
        descontoCentavos: i.descontoCentavos > 0 ? i.descontoCentavos : null,
        // Se a composição salva é a que o calendário sugere, volta no modo automático.
        automatico: composicao.mensal.quantidade === auto.mensal && composicao.semanal.quantidade === auto.semanal && composicao.diaria.quantidade === auto.diaria,
        composicao,
        disponivel: i.quantidade,
      };
    }),
  );
  const [escolhendoCliente, setEscolhendoCliente] = useState(false);
  const [escolhendoProduto, setEscolhendoProduto] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const periodoValido = inicio !== '' && fim !== '' && comporPeriodo(inicio, fim) !== null;
  const composicaoDias = periodoValido ? comporPeriodo(inicio, fim)! : null;

  // Quantos estão livres em cada produto, no período (muda quando as datas mudam).
  const idsProdutos = itens.map((i) => i.produtoId);
  const disp = useQuery({
    queryKey: ['disponibilidade', inicio, fim, idsProdutos.join(','), orcamento?.id],
    queryFn: () => {
      const q = new URLSearchParams({ inicio, fim, produtoIds: idsProdutos.join(',') });
      if (orcamento) q.set('ignorarOrcamentoId', String(orcamento.id));
      return api<Record<string, number>>(`/orcamentos/disponibilidade?${q}`);
    },
    enabled: periodoValido && idsProdutos.length > 0,
  });
  const itensComDisponibilidade = itens.map((i) => ({ ...i, disponivel: disp.data?.[i.produtoId] ?? i.disponivel }));

  function mudarPeriodo(novoInicio: string, novoFim: string) {
    setInicio(novoInicio);
    setFim(novoFim);
    setItens((lista) =>
      lista.map((i) => (i.automatico ? { ...i, composicao: recalcularQuantidades(i.composicao, novoInicio, novoFim) } : i)),
    );
    setErros({});
  }

  const mudarItem = (chave: number, mudancas: Partial<ItemForm>) =>
    setItens((lista) => lista.map((i) => (i.chave === chave ? { ...i, ...mudancas } : i)));

  function adicionarProduto(p: ProdutoDisponivelDto) {
    setItens((lista) => [
      ...lista,
      {
        chave: proximaChave.current++,
        produtoId: p.id,
        nome: p.nome,
        prefixo: p.prefixo,
        quantidade: 1,
        descontoCentavos: null,
        automatico: true,
        composicao: composicaoInicial(p.precos, inicio, fim),
        disponivel: p.disponivel,
      },
    ]);
    setEscolhendoProduto(false);
  }

  const corpo = () => ({
    clienteId: cliente?.id as number,
    validadeAte,
    inicioPrevisto: inicio,
    fimPrevisto: fim,
    observacoes,
    descontoCentavos: desconto ?? 0,
    itens: itensComDisponibilidade.map((i) => ({
      produtoId: i.produtoId,
      quantidade: i.quantidade,
      descontoCentavos: i.descontoCentavos ?? 0,
      periodos: periodosParaEnvio(i.composicao),
    })),
  });

  const totais = totaisDoOrcamento(
    itensComDisponibilidade.map((i) => ({
      quantidade: Number.isFinite(i.quantidade) ? i.quantidade : 0,
      descontoCentavos: Number.isFinite(i.descontoCentavos ?? 0) ? (i.descontoCentavos ?? 0) : 0,
      periodos: periodosParaEnvio(i.composicao).map((p) => ({ ...p, valorUnitarioCentavos: Number.isFinite(p.valorUnitarioCentavos) ? p.valorUnitarioCentavos : 0 })),
    })),
    Number.isFinite(desconto ?? 0) ? (desconto ?? 0) : 0,
  );

  const salvar = useMutation({
    mutationFn: async ({ gerar }: { gerar: boolean }) => {
      const salvo = editando
        ? await api<OrcamentoDto>(`/orcamentos/${orcamento.id}`, { metodo: 'PUT', corpo: corpo() })
        : await api<OrcamentoDto>('/orcamentos', { corpo: corpo() });
      if (!gerar) return { salvo, gerado: false, erroPdf: '' };
      try {
        return { salvo: await api<OrcamentoDto>(`/orcamentos/${salvo.id}/gerar-pdf`, { metodo: 'POST', corpo: {} }), gerado: true, erroPdf: '' };
      } catch (e) {
        // O orçamento já foi salvo como rascunho; a pessoa vê o motivo e tenta gerar de novo.
        return { salvo, gerado: false, erroPdf: e instanceof ApiError ? e.message : 'Não foi possível gerar o PDF.' };
      }
    },
    onSuccess: ({ salvo, gerado, erroPdf }) => {
      void qc.invalidateQueries({ queryKey: ['orcamentos'] });
      void qc.invalidateQueries({ queryKey: ['orcamento', String(salvo.id)] });
      void qc.invalidateQueries({ queryKey: ['historico-cliente'] });
      if (erroPdf) toast.error(`Orçamento salvo como rascunho, mas o PDF não saiu: ${erroPdf}`);
      else toast.success(gerado ? `Orçamento ${salvo.numero} gerado.` : 'Rascunho salvo.');
      void navegar(`/orcamentos/${salvo.id}`);
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setErros(e.campos);
        setErro(e.message);
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  function enviar(gerar: boolean) {
    setErro('');
    const problemas: Record<string, string> = {};
    if (!cliente) problemas.clienteId = 'Escolha o cliente.';
    if (!periodoValido) problemas.fimPrevisto = 'Escolha o período de locação no calendário.';
    if (gerar && itens.length === 0) problemas.itens = 'Adicione ao menos um produto.';
    itensComDisponibilidade.forEach((i, idx) => {
      if (!(i.quantidade >= 1)) problemas[`itens.${idx}.quantidade`] = 'Informe a quantidade.';
      else if (i.quantidade > i.disponivel) problemas[`itens.${idx}.quantidade`] = `Só ${i.disponivel} livre${i.disponivel === 1 ? '' : 's'} neste período.`;
    });
    if (Object.keys(problemas).length === 0) {
      const r = salvarOrcamentoSchema.safeParse(corpo());
      if (!r.success) for (const i of r.error.issues) problemas[i.path.join('.')] ??= i.message;
    }
    if (Object.keys(problemas).length > 0) {
      setErros(problemas);
      setErro(Object.values(problemas)[0]!);
      return;
    }
    setErros({});
    salvar.mutate({ gerar });
  }

  const errosDoItem = (idx: number) =>
    Object.fromEntries(
      Object.entries(erros)
        .filter(([k]) => k.startsWith(`itens.${idx}.`))
        .map(([k, v]) => [k.slice(`itens.${idx}.`.length), v]),
    );

  return (
    <div>
      <Link
        to={editando ? `/orcamentos/${orcamento.id}` : '/orcamentos'}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {editando ? orcamento.numero : 'Orçamentos'}
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{editando ? `Editar ${orcamento.numero}` : 'Novo orçamento'}</h1>
        {editando && <BadgeStatus status={orcamento.status} />}
      </div>

      {editando && orcamento.status !== 'rascunho' && (
        <div className="mb-5 flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <p>Ao salvar, o orçamento volta a rascunho. Gere o PDF de novo para uma versão atualizada; as anteriores continuam no histórico.</p>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Cliente</CardTitle>
              </CardHeader>
              <CardContent>
                {cliente ? (
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <User className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{cliente.nome}</p>
                        <p className="font-mono text-xs text-muted-foreground tabular-nums">{formatarDocumento(cliente.documento)}</p>
                      </div>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={() => setEscolhendoCliente(true)}>
                      Trocar
                    </Button>
                  </div>
                ) : (
                  <Button type="button" variant="outline" className="w-full" onClick={() => setEscolhendoCliente(true)}>
                    <User />
                    Escolher o cliente
                  </Button>
                )}
                {erros.clienteId && <FieldError className="mt-2">{erros.clienteId}</FieldError>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Período de locação</CardTitle>
              </CardHeader>
              <CardContent>
                <Campo id="periodo" rotulo="De tal dia até tal dia" erro={erros.fimPrevisto ?? erros.inicioPrevisto}>
                  <SeletorPeriodo id="periodo" inicio={inicio} fim={fim} aoMudar={mudarPeriodo} minimo={padroes.hoje} invalido={!!erros.fimPrevisto} />
                </Campo>
                {composicaoDias && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {composicaoDias.totalDias} {composicaoDias.totalDias === 1 ? 'dia' : 'dias'}
                    {' = '}
                    {[
                      composicaoDias.meses > 0 && `${composicaoDias.meses} ${composicaoDias.meses === 1 ? 'mês' : 'meses'}`,
                      composicaoDias.semanas > 0 && `${composicaoDias.semanas} ${composicaoDias.semanas === 1 ? 'semana' : 'semanas'}`,
                      composicaoDias.dias > 0 && `${composicaoDias.dias} ${composicaoDias.dias === 1 ? 'dia' : 'dias'}`,
                    ]
                      .filter(Boolean)
                      .join(' + ')}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <section aria-labelledby="titulo-itens">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 id="titulo-itens" className="text-lg font-semibold tracking-tight">
                Produtos
              </h2>
              <Button type="button" onClick={() => setEscolhendoProduto(true)} disabled={!periodoValido}>
                <Plus />
                Adicionar produto
              </Button>
            </div>
            {itens.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-card px-6 py-10 text-center">
                <p className="font-medium">Nenhum produto ainda</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                  {periodoValido
                    ? 'Adicione os produtos: a lista mostra quantos estão livres no período escolhido.'
                    : 'Escolha o período de locação primeiro; assim o sistema mostra quantos produtos estão livres.'}
                </p>
                {erros.itens && <FieldError className="mt-2">{erros.itens}</FieldError>}
              </div>
            ) : (
              <div className="space-y-4">
                {itensComDisponibilidade.map((item, idx) => (
                  <CartaoItem
                    key={item.chave}
                    item={item}
                    inicio={inicio}
                    fim={fim}
                    erros={errosDoItem(idx)}
                    aoMudar={(m) => mudarItem(item.chave, m)}
                    aoRemover={() => setItens((l) => l.filter((x) => x.chave !== item.chave))}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6" aria-label="Resumo do orçamento">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Resumo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="tabular-nums">{formatarReais(totais.subtotalCentavos)}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt>
                    <Label htmlFor="desconto-geral" className="font-normal text-muted-foreground">
                      Desconto geral
                    </Label>
                  </dt>
                  <dd className="w-32">
                    <CampoDinheiro id="desconto-geral" valor={desconto} aoMudar={setDesconto} invalido={!!erros.descontoCentavos} />
                  </dd>
                </div>
                {erros.descontoCentavos && <FieldError>{erros.descontoCentavos}</FieldError>}
                <div className="flex items-baseline justify-between gap-4 border-t pt-3">
                  <dt className="font-medium">Total</dt>
                  <dd className="text-2xl font-semibold tabular-nums">{formatarReais(totais.totalCentavos)}</dd>
                </div>
              </dl>

              <Campo
                id="validade"
                rotulo="Válido até"
                erro={erros.validadeAte}
                dica={`Depois dessa data o orçamento aparece como expirado.`}
              >
                <SeletorData id="validade" valor={validadeAte} aoMudar={setValidadeAte} minimo={padroes.hoje} invalido={!!erros.validadeAte} />
              </Campo>

              <Campo id="observacoes" rotulo="Observações (aparecem no PDF)" erro={erros.observacoes}>
                <Textarea id="observacoes" rows={3} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Entrega, pagamento, condições..." />
              </Campo>

              {erro && (
                <div className="hidden xl:block">
                  <FieldError role="alert">{erro}</FieldError>
                </div>
              )}

              <div className="hidden space-y-2 xl:block">
                <Button type="button" className="w-full" disabled={salvar.isPending} onClick={() => enviar(true)}>
                  {salvar.isPending && salvar.variables?.gerar ? <Loader2 className="animate-spin" /> : <FileText />}
                  Salvar e gerar PDF
                </Button>
                <Button type="button" variant="outline" className="w-full" disabled={salvar.isPending} onClick={() => enviar(false)}>
                  {salvar.isPending && !salvar.variables?.gerar ? <Loader2 className="animate-spin" /> : <Save />}
                  Salvar rascunho
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Gerar o orçamento <strong>não reserva</strong> estoque. A reserva de {padroes.reservaDias} dias começa quando ele é aprovado.
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* Abaixo de xl o resumo não fica fixo ao lado: a barra do rodapé mantém o total e os botões sempre à mão. */}
      <BarraSalvar
        className="mt-5 xl:hidden"
        erro={erro}
        resumo={
          <span>
            Total <strong className="tabular-nums">{formatarReais(totais.totalCentavos)}</strong>
          </span>
        }
      >
        <Button type="button" variant="outline" disabled={salvar.isPending} onClick={() => enviar(false)}>
          {salvar.isPending && !salvar.variables?.gerar ? <Loader2 className="animate-spin" /> : <Save />}
          Salvar rascunho
        </Button>
        <Button type="button" disabled={salvar.isPending} onClick={() => enviar(true)}>
          {salvar.isPending && salvar.variables?.gerar ? <Loader2 className="animate-spin" /> : <FileText />}
          Salvar e gerar PDF
        </Button>
      </BarraSalvar>

      <EscolherCliente
        aberto={escolhendoCliente}
        aoFechar={() => setEscolhendoCliente(false)}
        aoEscolher={(c) => {
          setCliente(c);
          setEscolhendoCliente(false);
        }}
      />
      <EscolherProduto
        aberto={escolhendoProduto}
        aoFechar={() => setEscolhendoProduto(false)}
        inicio={inicio}
        fim={fim}
        ignorarOrcamentoId={orcamento?.id}
        jaAdicionados={new Set(idsProdutos)}
        aoAdicionar={adicionarProduto}
      />
      {periodoValido && <span className="sr-only">Período de {formatarDataIso(inicio)} a {formatarDataIso(fim)}</span>}
    </div>
  );
}

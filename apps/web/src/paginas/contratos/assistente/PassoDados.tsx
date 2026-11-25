import {
  nomeComMarca,
  comporPeriodo,
  formatarReais,
  salvarContratoSchema,
  totaisDoOrcamento,
  type ClienteResumoDto,
  type ContratoDto,
  type ItemContratoDto,
  type ItemOrcamentoDto,
  type OrcamentoDto,
  type ProdutoDisponivelDto,
  type UnidadeLivreDto,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Info, Loader2, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { CampoDinheiro } from '@/componentes/CampoDinheiro';
import { CartaoCliente } from '@/componentes/orcamentos/CartaoCliente';
import { CartaoItem } from '@/componentes/orcamentos/CartaoItem';
import { CartaoPeriodo, type MeiaDiaria } from '@/componentes/orcamentos/CartaoPeriodo';
import { EscolherCliente } from '@/componentes/orcamentos/EscolherCliente';
import { EscolherProduto } from '@/componentes/orcamentos/EscolherProduto';
import { SeletorUnidades } from '@/componentes/contratos/SeletorUnidades';
import { api, ApiError } from '@/lib/api';
import {
  composicaoEhAutomatica,
  composicaoDePeriodos,
  composicaoInicial,
  periodosParaEnvio,
  recalcularQuantidades,
  textoDoPeriodo,
  type ItemForm,
} from '@/lib/orcamento';

interface Props {
  contrato?: ContratoDto;
  /** Orçamento aprovado de onde o contrato nasce: os dados vêm dele e podem ser ajustados. */
  orcamento: OrcamentoDto | null;
  clienteInicial: ClienteResumoDto | null;
  hoje: string;
  cancelarPara: string;
  aoSalvar(contrato: ContratoDto): void;
}

/** Passo 1: cliente, período e equipamentos (com as unidades escolhidas nos produtos por unidade). */
export function PassoDados({ contrato, orcamento, clienteInicial, hoje, cancelarPara, aoSalvar }: Props) {
  const editando = contrato !== undefined;
  const qc = useQueryClient();
  const proximaChave = useRef(1);
  const orcamentoDeOrigemId = contrato?.orcamento?.id ?? orcamento?.id;

  const [cliente, setCliente] = useState<ClienteResumoDto | null>(contrato?.cliente ?? orcamento?.cliente ?? clienteInicial);
  const [inicio, setInicio] = useState(contrato?.inicioEm ?? orcamento?.inicioPrevisto ?? '');
  const [fim, setFim] = useState(contrato?.vencimentoEm ?? orcamento?.fimPrevisto ?? '');
  const origemMeia = contrato ?? orcamento;
  const [meia, setMeia] = useState<MeiaDiaria | null>(origemMeia?.meiaDiariaDe && origemMeia.meiaDiariaAte ? { de: origemMeia.meiaDiariaDe, ate: origemMeia.meiaDiariaAte } : null);
  const descontoInicial = contrato?.descontoCentavos ?? orcamento?.descontoCentavos ?? 0;
  const [desconto, setDesconto] = useState<number | null>(descontoInicial > 0 ? descontoInicial : null);
  const entregaInicial = contrato?.entregaCentavos ?? orcamento?.entregaCentavos ?? 0;
  const [entrega, setEntrega] = useState<number | null>(entregaInicial > 0 ? entregaInicial : null);
  const [itens, setItens] = useState<ItemForm[]>(() => {
    const origem = contrato ?? orcamento;
    const ini = contrato?.inicioEm ?? orcamento?.inicioPrevisto ?? '';
    const vence = contrato?.vencimentoEm ?? orcamento?.fimPrevisto ?? '';
    const itensDeOrigem: (ItemContratoDto | ItemOrcamentoDto)[] = origem?.itens ?? [];
    return itensDeOrigem.map((i) => {
      const composicao = composicaoDePeriodos(i.periodos);
      return {
        chave: proximaChave.current++,
        produtoId: i.produtoId,
        nome: nomeComMarca(i.produtoNome, i.produtoMarca),
        prefixo: i.produtoPrefixo,
        quantidade: i.quantidade,
        descontoCentavos: i.descontoCentavos > 0 ? i.descontoCentavos : null,
        // Se a composição salva é a que o calendário sugere, volta no modo automático.
        automatico: composicaoEhAutomatica(composicao, ini, vence, !!(origem?.meiaDiariaDe)),
        composicao,
        disponivel: i.quantidade,
        controle: i.controle,
        unidades: 'unidades' in i ? i.unidades.map(({ id, codigo, patrimonio }) => ({ id, codigo, patrimonio })) : [],
      };
    });
  });
  const [escolhendoCliente, setEscolhendoCliente] = useState(false);
  const [escolhendoProduto, setEscolhendoProduto] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const periodoValido = inicio !== '' && fim !== '' && comporPeriodo(inicio, fim) !== null;

  // Quantos estão livres em cada produto, no período (muda quando as datas mudam).
  const idsProdutos = itens.map((i) => i.produtoId);
  const disp = useQuery({
    queryKey: ['disponibilidade', inicio, fim, idsProdutos.join(','), 'contrato', contrato?.id, orcamentoDeOrigemId],
    queryFn: () => {
      const q = new URLSearchParams({ inicio, fim, produtoIds: idsProdutos.join(',') });
      if (contrato) q.set('ignorarContratoId', String(contrato.id));
      if (orcamentoDeOrigemId) q.set('ignorarOrcamentoId', String(orcamentoDeOrigemId));
      return api<Record<string, number>>(`/orcamentos/disponibilidade?${q}`);
    },
    enabled: periodoValido && idsProdutos.length > 0,
  });
  const itensComDisponibilidade = itens.map((i) => ({ ...i, disponivel: disp.data?.[i.produtoId] ?? i.disponivel }));

  function mudarPeriodo(novoInicio: string, novoFim: string) {
    // A meia diária só existe em locação de um dia: mudando para vários dias, ela sai.
    const novaMeia = novoInicio === novoFim ? meia : null;
    setInicio(novoInicio);
    setFim(novoFim);
    setMeia(novaMeia);
    setItens((lista) => lista.map((i) => (i.automatico ? { ...i, composicao: recalcularQuantidades(i.composicao, novoInicio, novoFim, novaMeia !== null) } : i)));
    setErros({});
  }

  function mudarMeia(nova: MeiaDiaria | null) {
    setMeia(nova);
    setItens((lista) => lista.map((i) => (i.automatico ? { ...i, composicao: recalcularQuantidades(i.composicao, inicio, fim, nova !== null) } : i)));
  }

  function mudarItem(chave: number, mudancas: Partial<ItemForm>) {
    setItens((lista) =>
      lista.map((i) => {
        if (i.chave !== chave) return i;
        const novo = { ...i, ...mudancas };
        // Diminuiu a quantidade: tira as unidades que passaram do total.
        if (novo.unidades && Number.isFinite(novo.quantidade) && novo.unidades.length > novo.quantidade) {
          novo.unidades = novo.unidades.slice(0, Math.max(0, novo.quantidade));
        }
        return novo;
      }),
    );
  }

  function adicionarProduto(p: ProdutoDisponivelDto) {
    setItens((lista) => [
      ...lista,
      {
        chave: proximaChave.current++,
        produtoId: p.id,
        nome: nomeComMarca(p.nome, p.marca),
        prefixo: p.prefixo,
        quantidade: 1,
        descontoCentavos: null,
        automatico: true,
        composicao: composicaoInicial(p.precos, inicio, fim, meia !== null),
        disponivel: p.disponivel,
        controle: p.controle,
        unidades: [],
      },
    ]);
    setEscolhendoProduto(false);
  }

  const corpo = () => ({
    clienteId: cliente?.id as number,
    orcamentoId: orcamentoDeOrigemId ?? null,
    inicioEm: inicio,
    vencimentoEm: fim,
    meiaDiariaDe: meia?.de ?? null,
    meiaDiariaAte: meia?.ate ?? null,
    descontoCentavos: desconto ?? 0,
    entregaCentavos: entrega ?? 0,
    itens: itensComDisponibilidade.map((i) => ({
      produtoId: i.produtoId,
      quantidade: i.quantidade,
      descontoCentavos: i.descontoCentavos ?? 0,
      periodos: periodosParaEnvio(i.composicao),
      unidadeIds: (i.unidades ?? []).map((u) => u.id),
    })),
  });

  const totais = totaisDoOrcamento(
    itensComDisponibilidade.map((i) => ({
      quantidade: Number.isFinite(i.quantidade) ? i.quantidade : 0,
      descontoCentavos: Number.isFinite(i.descontoCentavos ?? 0) ? (i.descontoCentavos ?? 0) : 0,
      periodos: periodosParaEnvio(i.composicao).map((p) => ({ ...p, valorUnitarioCentavos: Number.isFinite(p.valorUnitarioCentavos) ? p.valorUnitarioCentavos : 0 })),
    })),
    Number.isFinite(desconto ?? 0) ? (desconto ?? 0) : 0,
    Number.isFinite(entrega ?? 0) ? (entrega ?? 0) : 0,
  );

  const salvar = useMutation({
    mutationFn: () => (editando ? api<ContratoDto>(`/contratos/${contrato.id}`, { metodo: 'PUT', corpo: corpo() }) : api<ContratoDto>('/contratos', { corpo: corpo() })),
    onSuccess: (salvo) => {
      void qc.invalidateQueries({ queryKey: ['contratos'] });
      void qc.invalidateQueries({ queryKey: ['disponibilidade'] });
      void qc.invalidateQueries({ queryKey: ['produtos-disponiveis'] });
      if (orcamentoDeOrigemId) void qc.invalidateQueries({ queryKey: ['orcamento', String(orcamentoDeOrigemId)] });
      qc.setQueryData(['contrato', String(salvo.id)], salvo);
      aoSalvar(salvo);
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setErros(e.campos);
        setErro(e.message);
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  function continuar() {
    setErro('');
    const problemas: Record<string, string> = {};
    if (!cliente) problemas.clienteId = 'Escolha o cliente.';
    if (!periodoValido) problemas.vencimentoEm = 'Escolha o período de locação no calendário.';
    if (itens.length === 0) problemas.itens = 'Adicione ao menos um equipamento.';
    itensComDisponibilidade.forEach((i, idx) => {
      if (!(i.quantidade >= 1)) problemas[`itens.${idx}.quantidade`] = 'Informe a quantidade.';
      else if (i.quantidade > i.disponivel) problemas[`itens.${idx}.quantidade`] = `Só ${i.disponivel} livre${i.disponivel === 1 ? '' : 's'} neste período.`;
      else if (i.controle === 'unidade' && (i.unidades?.length ?? 0) !== i.quantidade) {
        problemas[`itens.${idx}.unidadeIds`] = `Escolha ${i.quantidade} unidade${i.quantidade === 1 ? '' : 's'} (${i.unidades?.length ?? 0} escolhida${(i.unidades?.length ?? 0) === 1 ? '' : 's'}).`;
      }
    });
    if (Object.keys(problemas).length === 0) {
      const r = salvarContratoSchema.safeParse(corpo());
      if (!r.success) for (const i of r.error.issues) problemas[i.path.join('.')] ??= i.message;
    }
    if (Object.keys(problemas).length > 0) {
      setErros(problemas);
      setErro(Object.values(problemas)[0]!);
      return;
    }
    setErros({});
    salvar.mutate();
  }

  const errosDoItem = (idx: number) =>
    Object.fromEntries(
      Object.entries(erros)
        .filter(([k]) => k.startsWith(`itens.${idx}.`))
        .map(([k, v]) => [k.slice(`itens.${idx}.`.length), v]),
    );

  return (
    <div>
      {orcamento && !editando && (
        <div className="mb-5 flex items-start gap-2 rounded-md border bg-muted/50 px-3 py-2.5 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p>
            Dados trazidos do orçamento <strong>{orcamento.numero}</strong>. Você pode ajustar tudo aqui; nos produtos por unidade, escolha as unidades que vão para o cliente.
          </p>
        </div>
      )}
      {contrato && contrato.status !== 'rascunho' && (
        <div className="mb-5 flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <p>Ao salvar, o contrato volta a rascunho e o estoque é liberado até gerar o PDF de novo.</p>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <CartaoCliente cliente={cliente} erro={erros.clienteId} aoEscolher={() => setEscolhendoCliente(true)} />
            <CartaoPeriodo inicio={inicio} fim={fim} aoMudar={mudarPeriodo} minimo={undefined} erro={erros.vencimentoEm ?? erros.inicioEm} meia={meia} aoMudarMeia={mudarMeia} erroMeia={erros.meiaDiariaDe} />
          </div>

          <section aria-labelledby="titulo-itens">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 id="titulo-itens" className="text-lg font-semibold tracking-tight">
                Equipamentos
              </h2>
              <Button type="button" onClick={() => setEscolhendoProduto(true)} disabled={!periodoValido}>
                <Plus />
                Adicionar produto
              </Button>
            </div>
            {itens.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-card px-6 py-10 text-center">
                <p className="font-medium">Nenhum equipamento ainda</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                  {periodoValido
                    ? 'Adicione os produtos.'
                    : 'Escolha o período de locação primeiro.'}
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
                    meiaDiaria={meia !== null}
                    erros={errosDoItem(idx)}
                    aoMudar={(m) => mudarItem(item.chave, m)}
                    aoRemover={() => setItens((l) => l.filter((x) => x.chave !== item.chave))}
                    extra={
                      item.controle === 'unidade' ? (
                        <SeletorUnidades
                          produtoId={item.produtoId}
                          nome={item.nome}
                          quantidade={item.quantidade}
                          escolhidas={item.unidades ?? []}
                          inicio={inicio}
                          fim={fim}
                          ignorarContratoId={contrato?.id}
                          erro={errosDoItem(idx).unidadeIds}
                          aoMudar={(unidades: UnidadeLivreDto[]) => mudarItem(item.chave, { unidades })}
                        />
                      ) : null
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6" aria-label="Resumo do contrato">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Resumo</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                {textoDoPeriodo(inicio, fim, meia) && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Período</dt>
                    <dd className="text-right tabular-nums">{textoDoPeriodo(inicio, fim, meia)}</dd>
                  </div>
                )}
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
                <div className="flex items-center justify-between gap-4">
                  <dt>
                    <Label htmlFor="taxa-entrega" className="font-normal text-muted-foreground">
                      Deslocamento de entrega e retirada
                    </Label>
                  </dt>
                  <dd className="w-32">
                    <CampoDinheiro id="taxa-entrega" valor={entrega} aoMudar={setEntrega} invalido={!!erros.entregaCentavos} />
                  </dd>
                </div>
                {erros.entregaCentavos && <FieldError>{erros.entregaCentavos}</FieldError>}
                <div className="flex items-baseline justify-between gap-4 border-t pt-3">
                  <dt className="font-medium">Total</dt>
                  <dd className="text-2xl font-semibold tabular-nums">{formatarReais(totais.totalCentavos)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </aside>
      </div>

      <BarraSalvar className="mt-5" erro={erro}>
        <Button type="button" variant="outline" render={<Link to={cancelarPara} />} nativeButton={false}>
          Cancelar
        </Button>
        <Button type="button" disabled={salvar.isPending} onClick={continuar}>
          {salvar.isPending && <Loader2 className="animate-spin" />}
          Salvar e continuar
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
        ignorarOrcamentoId={orcamentoDeOrigemId}
        ignorarContratoId={contrato?.id}
        jaAdicionados={new Set(idsProdutos)}
        aoAdicionar={adicionarProduto}
      />
    </div>
  );
}

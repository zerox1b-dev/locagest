import {
  condicoesPadrao,
  type ClienteResumoDto,
  type ContratoDto,
  type OrcamentoDto,
  type PadroesContratoDto,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Carregando } from '@/componentes/Carregando';
import { BadgeStatusContrato } from '@/componentes/contratos/BadgeStatusContrato';
import { api, ApiError } from '@/lib/api';
import { condicoesParaForm, formParaCondicoes, PASSOS_DO_CONTRATO, proximoPasso, type CondicoesForm } from '@/lib/contrato';
import { cn } from '@/lib/utils';
import { PassoCondicoes } from './PassoCondicoes';
import { PassoDados } from './PassoDados';
import { PassoModelo } from './PassoModelo';
import { PassoRevisao } from './PassoRevisao';
import { formParaTestemunhas, PassoTestemunhas, testemunhasParaForm, type TestemunhaForm } from './PassoTestemunhas';

/**
 * Passo a passo do contrato: dados e equipamentos, modelo, condições, cliente e testemunhas, e revisão com o PDF.
 * Rotas: /contratos/novo (opcionalmente ?orcamentoId= ou ?clienteId=) e /contratos/:id/editar?passo=N.
 */
export function AssistenteContrato() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const orcamentoId = id === undefined ? params.get('orcamentoId') : null;
  const clienteId = id === undefined && orcamentoId === null ? params.get('clienteId') : null;

  const padroes = useQuery({ queryKey: ['contratos-padroes'], queryFn: () => api<PadroesContratoDto>('/contratos/padroes'), staleTime: 60_000 });
  const contrato = useQuery({ queryKey: ['contrato', id], queryFn: () => api<ContratoDto>(`/contratos/${id}`), enabled: id !== undefined });
  const orcamento = useQuery({ queryKey: ['orcamento', orcamentoId], queryFn: () => api<OrcamentoDto>(`/orcamentos/${orcamentoId}`), enabled: orcamentoId !== null });
  const cliente = useQuery({ queryKey: ['cliente', clienteId], queryFn: () => api<ClienteResumoDto>(`/clientes/${clienteId}`), enabled: clienteId !== null });

  if (padroes.isPending || (id !== undefined && contrato.isPending) || (orcamentoId !== null && orcamento.isPending) || (clienteId !== null && cliente.isPending)) {
    return <Carregando />;
  }
  const erro = padroes.error ?? contrato.error ?? orcamento.error;
  if (erro || !padroes.data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {erro?.message ?? 'Não foi possível carregar.'}
      </p>
    );
  }
  // Remonta a cada gravação: os passos sempre partem do que está salvo no servidor.
  const chave = contrato.data ? `${contrato.data.id}:${contrato.data.atualizadoEm}` : 'novo';
  return <Assistente key={chave} contrato={contrato.data} orcamento={orcamento.data ?? null} clienteInicial={cliente.data ?? null} dados={padroes.data} />;
}

function Assistente({ contrato, orcamento, clienteInicial, dados }: { contrato?: ContratoDto; orcamento: OrcamentoDto | null; clienteInicial: ClienteResumoDto | null; dados: PadroesContratoDto }) {
  const navegar = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();

  const editavel = !contrato || contrato.status === 'rascunho' || contrato.status === 'gerado';
  const pedido = Number(params.get('passo'));
  const passo = !contrato ? 1 : pedido >= 1 && pedido <= 5 ? pedido : proximoPasso(contrato);

  const [modeloId, setModeloId] = useState<number | null>(contrato?.modelo?.id ?? null);
  const [condicoes, setCondicoes] = useState<CondicoesForm>(() =>
    condicoesParaForm(contrato?.condicoesDefinidas ? contrato.condicoes : condicoesPadrao(dados.padroes, contrato?.totalCentavos ?? 0)),
  );
  const [errosCondicoes, setErrosCondicoes] = useState<Record<string, string>>({});
  const [testemunhas, setTestemunhas] = useState<TestemunhaForm[]>(() => testemunhasParaForm(contrato ?? { testemunhas: [] }));
  const [errosTestemunhas, setErrosTestemunhas] = useState<Record<string, string>>({});

  const irParaPasso = (n: number) => {
    if (contrato) void navegar(`/contratos/${contrato.id}/editar?passo=${n}`);
  };

  const salvarCondicoes = useMutation({
    mutationFn: () => {
      const { condicoes: c, erros } = formParaCondicoes(condicoes);
      if (Object.keys(erros).length > 0) throw new ApiError('Confira os campos destacados.', 400, erros);
      return api<ContratoDto>(`/contratos/${contrato!.id}/condicoes`, { metodo: 'PUT', corpo: { modeloId, condicoes: c } });
    },
    onSuccess: (salvo) => {
      qc.setQueryData(['contrato', String(salvo.id)], salvo);
      void qc.invalidateQueries({ queryKey: ['contratos'] });
      setErrosCondicoes({});
      void navegar(`/contratos/${salvo.id}/editar?passo=4`);
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.campos).length > 0) {
        // Os erros do servidor vêm como "condicoes.multaValor"; a tela usa só o nome do campo.
        setErrosCondicoes(Object.fromEntries(Object.entries(e.campos).map(([k, v]) => [k.replace(/^condicoes\./, ''), v])));
      } else {
        setErrosCondicoes({});
        toast.error(e instanceof ApiError ? e.message : 'Não foi possível salvar. Tente novamente.');
      }
    },
  });

  const salvarTestemunhas = useMutation({
    mutationFn: () => {
      const { testemunhas: lista, erros } = formParaTestemunhas(testemunhas);
      if (Object.keys(erros).length > 0) throw new ApiError('Confira os campos destacados.', 400, erros);
      return api<ContratoDto>(`/contratos/${contrato!.id}/testemunhas`, { metodo: 'PUT', corpo: { testemunhas: lista } });
    },
    onSuccess: (salvo) => {
      qc.setQueryData(['contrato', String(salvo.id)], salvo);
      void qc.invalidateQueries({ queryKey: ['contratos'] });
      setErrosTestemunhas({});
      void navegar(`/contratos/${salvo.id}/editar?passo=5`);
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.campos).length > 0) {
        // Os erros do servidor vêm como "testemunhas.0.cpf"; a tela usa "0.cpf".
        setErrosTestemunhas(Object.fromEntries(Object.entries(e.campos).map(([k, v]) => [k.replace(/^testemunhas\./, ''), v])));
      } else {
        setErrosTestemunhas({});
        toast.error(e instanceof ApiError ? e.message : 'Não foi possível salvar. Tente novamente.');
      }
    },
  });

  const voltarPara = contrato ? `/contratos/${contrato.id}` : orcamento ? `/orcamentos/${orcamento.id}` : '/contratos';

  return (
    <div>
      <Link to={voltarPara} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {contrato ? contrato.numero : orcamento ? orcamento.numero : 'Contratos'}
      </Link>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{contrato ? `Contrato ${contrato.numero}` : 'Novo contrato'}</h1>
        {contrato && <BadgeStatusContrato status={contrato.status} />}
      </div>

      {!editavel ? (
        <div className="rounded-lg border bg-card px-5 py-6 text-sm">
          <p className="font-medium">Este contrato não pode mais ser editado.</p>
          <p className="mt-1 text-muted-foreground">Contrato ativo, encerrado ou cancelado fica como está. Para mudar o vencimento, use "Renovar" na tela do contrato.</p>
          <Link to={`/contratos/${contrato!.id}`} className="mt-3 inline-block font-medium underline underline-offset-2">
            Voltar para o contrato
          </Link>
        </div>
      ) : (
        <>
          <ol className="mb-6 grid gap-2 sm:grid-cols-5" aria-label="Passos do contrato">
            {PASSOS_DO_CONTRATO.map((p) => {
              const feito = p.numero < passo;
              const atual = p.numero === passo;
              const liberado = !!contrato && p.numero <= (contrato.itens.length > 0 ? 5 : 1);
              return (
                <li key={p.numero}>
                  <button
                    type="button"
                    disabled={!liberado || atual}
                    aria-current={atual ? 'step' : undefined}
                    onClick={() => irParaPasso(p.numero)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg border bg-card px-3 py-2.5 text-left text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                      atual ? 'border-primary bg-accent/50 font-medium ring-1 ring-primary' : liberado ? 'hover:bg-muted/50' : 'opacity-60',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums',
                        atual ? 'border-primary bg-primary text-primary-foreground' : feito ? 'border-success bg-success text-white' : 'border-input text-muted-foreground',
                      )}
                      aria-hidden
                    >
                      {feito ? <Check className="size-3.5" /> : p.numero}
                    </span>
                    {p.rotulo}
                  </button>
                </li>
              );
            })}
          </ol>

          {passo === 1 && (
            <PassoDados
              contrato={contrato}
              orcamento={orcamento}
              clienteInicial={clienteInicial}
              hoje={dados.hoje}
              cancelarPara={voltarPara}
              aoSalvar={(salvo) => {
                void navegar(`/contratos/${salvo.id}/editar?passo=2`, { replace: !contrato });
              }}
            />
          )}
          {passo === 2 && contrato && <PassoModelo modeloId={modeloId} aoEscolher={setModeloId} aoVoltar={() => irParaPasso(1)} aoContinuar={() => irParaPasso(3)} />}
          {passo === 3 && contrato && (
            <PassoCondicoes
              contrato={contrato}
              padroes={dados.padroes}
              valor={condicoes}
              aoMudar={setCondicoes}
              erros={errosCondicoes}
              salvando={salvarCondicoes.isPending}
              aoVoltar={() => irParaPasso(2)}
              aoSalvar={() => (modeloId === null ? irParaPasso(2) : salvarCondicoes.mutate())}
            />
          )}
          {passo === 4 && contrato && (
            <PassoTestemunhas
              contrato={contrato}
              valor={testemunhas}
              aoMudar={setTestemunhas}
              erros={errosTestemunhas}
              salvando={salvarTestemunhas.isPending}
              aoVoltar={() => irParaPasso(3)}
              aoSalvar={() => salvarTestemunhas.mutate()}
            />
          )}
          {passo === 5 && contrato && <PassoRevisao contrato={contrato} irParaPasso={irParaPasso} />}
        </>
      )}
    </div>
  );
}

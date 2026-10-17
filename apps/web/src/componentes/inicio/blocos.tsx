import {
  faixaDeVencimento,
  formatarDataIso,
  formatarReais,
  ROTULO_BLOCO_INICIO,
  ROTULO_STATUS_ORCAMENTO,
  type BlocoInicio,
  type ContratoResumoDto,
  type InicioResumoDto,
  type Pagina,
} from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Bloco, EstadoDoBloco, Vazio } from '@/componentes/inicio/Bloco';
import { api } from '@/lib/api';
import { ESTILO_DA_FAIXA } from '@/lib/avisos';
import { prazoDoContrato } from '@/lib/contrato';
import { mesCurto, mesPorExtenso, useResumoInicio, variacaoPercentual } from '@/lib/inicio';
import { cn } from '@/lib/utils';

const LinkDoBloco = ({ para, children }: { para: string; children: ReactNode }) => (
  <Link to={para} className="text-primary hover:underline">
    {children}
  </Link>
);

// ---- Contratos ------------------------------------------------------------------------------

const QUANTOS = 8;
const JANELA_A_VENCER = 30;
const JANELA_PERTO_DE_VENCER = 7;

function ColunaDeContratos({ chave, titulo, consulta, vazio, verTodos }: { chave: string; titulo: string; consulta: string; vazio: string; verTodos: string }) {
  const { data, isPending, error } = useQuery({
    queryKey: ['contratos', 'inicio', chave],
    queryFn: () => api<Pagina<ContratoResumoDto>>(`/contratos?${consulta}&ordem=vencimento&direcao=asc&porPagina=${QUANTOS}`),
    refetchOnWindowFocus: true,
  });

  return (
    <div className="min-w-0 py-1 @3xl:px-5 @3xl:first:pl-0 @3xl:last:pr-0">
      <h3 className="flex items-baseline gap-2 text-xs font-medium text-muted-foreground">
        <span className="text-[1.75rem] leading-tight font-semibold text-foreground tabular-nums">{data?.total ?? '–'}</span>
        {titulo}
      </h3>
      <div className="mt-2">
        <EstadoDoBloco carregando={isPending} erro={error}>
          {data && data.total === 0 ? (
            <Vazio>{vazio}</Vazio>
          ) : (
            <>
              <ul className="divide-y">
                {data?.itens.map((c) => {
                  const prazo = prazoDoContrato(c);
                  const estilo = ESTILO_DA_FAIXA[faixaDeVencimento(c.diasParaVencer ?? 0)];
                  return (
                    <li key={c.id}>
                      <Link to={`/contratos/${c.id}`} className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none">
                        <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', estilo.ponto)} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{c.clienteNome}</span>
                          <span className="flex items-baseline justify-between gap-2 text-xs tabular-nums text-muted-foreground">
                            <span className="truncate">
                              <span className="font-mono">{c.numero}</span> · {formatarDataIso(c.vencimentoEm)}
                            </span>
                            {prazo && <span className={cn('shrink-0 font-medium', estilo.texto)}>{prazo.texto}</span>}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {data && data.total > data.itens.length && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Mostrando {data.itens.length} de {data.total}. <LinkDoBloco para={verTodos}>Ver todos</LinkDoBloco>
                </p>
              )}
            </>
          )}
        </EstadoDoBloco>
      </div>
    </div>
  );
}

function BlocoContratos() {
  return (
    <Bloco titulo="Contratos" acao={<LinkDoBloco para="/contratos">Ver todos</LinkDoBloco>}>
      {/* Três colunas com linha fina entre elas quando o bloco tem largura; empilha quando fica estreito. */}
      <div className="@container">
        <div className="grid gap-4 @3xl:grid-cols-3 @3xl:gap-0 @3xl:divide-x">
        <ColunaDeContratos chave="ativos" titulo="ativos agora" consulta="status=ativo" vazio="Nenhum contrato ativo" verTodos="/contratos?situacao=ativo" />
        <ColunaDeContratos
          chave="a-vencer"
          titulo={`vencem em ${JANELA_PERTO_DE_VENCER + 1} a ${JANELA_A_VENCER} dias`}
          consulta={`venceEmDias=${JANELA_A_VENCER}&venceDepoisDeDias=${JANELA_PERTO_DE_VENCER}`}
          vazio={`Nenhum contrato vence entre ${JANELA_PERTO_DE_VENCER + 1} e ${JANELA_A_VENCER} dias`}
          verTodos="/contratos?situacao=a_vencer"
        />
        <ColunaDeContratos
          chave="perto-de-vencer"
          titulo={`vencem em até ${JANELA_PERTO_DE_VENCER} dias`}
          consulta={`venceEmDias=${JANELA_PERTO_DE_VENCER}`}
          vazio={`Nenhum contrato vence em ${JANELA_PERTO_DE_VENCER} dias ou menos`}
          verTodos="/contratos?situacao=perto_de_vencer"
        />
        </div>
      </div>
    </Bloco>
  );
}

// ---- Resumo do mês --------------------------------------------------------------------------

function Variacao({ texto, bom }: { texto: string; bom: boolean | null }) {
  return <span className={cn('ml-1.5 text-xs font-medium', bom === null ? 'text-muted-foreground' : bom ? 'text-success' : 'text-destructive')}>{texto}</span>;
}

function BlocoResumo() {
  const { data, isPending, error } = useResumoInicio();
  const m = data?.mes;
  const pctValor = m ? variacaoPercentual(m.valorContratadoCentavos, m.valorMesAnteriorCentavos) : null;
  const difAprovados = m ? m.orcamentosAprovados - m.orcamentosAprovadosMesAnterior : 0;
  return (
    <Bloco titulo="Resumo do mês" subtitulo={m ? mesPorExtenso(m.referencia) : undefined}>
      <EstadoDoBloco carregando={isPending} erro={error}>
        {m && (
          <div className="@container">
          <dl className="grid grid-cols-2 gap-4 @2xl:grid-cols-4 @2xl:gap-0 @2xl:divide-x">
            <Numero rotulo="Valor contratado" valor={formatarReais(m.valorContratadoCentavos)}>
              {pctValor !== null && <Variacao texto={`${pctValor > 0 ? '+' : ''}${pctValor}%`} bom={pctValor === 0 ? null : pctValor > 0} />}
            </Numero>
            <Numero rotulo="Orçamentos aprovados" valor={String(m.orcamentosAprovados)}>
              {difAprovados !== 0 && <Variacao texto={`${difAprovados > 0 ? '+' : ''}${difAprovados}`} bom={difAprovados > 0} />}
            </Numero>
            <Numero rotulo="Orçamentos em aberto" valor={String(m.orcamentosEmAberto)} />
            <Numero rotulo="Reservas a expirar" valor={String(m.reservasAExpirar)}>
              {m.reservasAExpirar > 0 && <Variacao texto="até 5 dias" bom={false} />}
            </Numero>
          </dl>
          </div>
        )}
      </EstadoDoBloco>
    </Bloco>
  );
}

function Numero({ rotulo, valor, children }: { rotulo: string; valor: string; children?: ReactNode }) {
  return (
    <div className="min-w-0 @2xl:px-5 @2xl:first:pl-0 @2xl:last:pr-0">
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="mt-0.5 flex items-baseline truncate text-xl font-semibold tracking-tight tabular-nums">
        {valor}
        {children}
      </dd>
    </div>
  );
}

// ---- Contratos ativos no tempo --------------------------------------------------------------

const CONFIG_GRAFICO = { total: { label: 'Contratos ativos', color: 'var(--primary)' } } satisfies ChartConfig;

function BlocoGrafico() {
  const { data, isPending, error } = useResumoInicio();
  return (
    <Bloco titulo="Contratos ativos" subtitulo="últimos 12 meses">
      <EstadoDoBloco carregando={isPending} erro={error}>
        {data && (
          <ChartContainer config={CONFIG_GRAFICO} className="aspect-auto h-full min-h-32 w-full">
            <AreaChart data={data.contratosAtivosPorMes} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} accessibilityLayer>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="mes" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" tickFormatter={mesCurto} />
              <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={36} domain={[0, (max: number) => Math.max(5, Math.ceil(max * 1.15))]} />
              <ChartTooltip cursor={{ strokeDasharray: '3 3' }} content={<ChartTooltipContent formatadorDoRotulo={(r) => mesPorExtenso(String(r))} />} />
              <Area dataKey="total" type="monotone" stroke="var(--color-total)" fill="var(--color-total)" fillOpacity={0.12} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive />
            </AreaChart>
          </ChartContainer>
        )}
      </EstadoDoBloco>
    </Bloco>
  );
}

// ---- Estoque --------------------------------------------------------------------------------

const SITUACOES_ESTOQUE = [
  { chave: 'disponivel', rotulo: 'Disponível', cor: 'bg-success' },
  { chave: 'locado', rotulo: 'Locado', cor: 'bg-primary' },
  { chave: 'reservado', rotulo: 'Reservado', cor: 'bg-warning' },
  { chave: 'manutencao', rotulo: 'Em manutenção', cor: 'bg-muted-foreground/50' },
] as const;

function BlocoEstoque() {
  const { data, isPending, error } = useResumoInicio();
  const total = data ? SITUACOES_ESTOQUE.reduce((s, x) => s + data.estoque[x.chave], 0) : 0;
  return (
    <Bloco titulo="Estoque agora" subtitulo={data ? `${total} ${total === 1 ? 'item' : 'itens'}` : undefined} acao={<LinkDoBloco para="/produtos">Produtos</LinkDoBloco>}>
      <EstadoDoBloco carregando={isPending} erro={error}>
        {data && total === 0 ? (
          <Vazio>Nenhum item no estoque</Vazio>
        ) : (
          data && (
            <>
              <div className="mb-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Distribuição do estoque por situação">
                {SITUACOES_ESTOQUE.map((s) => (
                  <span key={s.chave} className={cn('transition-[flex-grow] duration-500', s.cor)} style={{ flexGrow: data.estoque[s.chave], flexBasis: 0 }} />
                ))}
              </div>
              <ul className="divide-y text-sm">
                {SITUACOES_ESTOQUE.map((s) => (
                  <li key={s.chave} className="flex items-center gap-2.5 py-1.5">
                    <span className={cn('size-2.5 rounded-[3px]', s.cor)} aria-hidden />
                    {s.rotulo}
                    <span className="ml-auto font-medium tabular-nums">{data.estoque[s.chave]}</span>
                  </li>
                ))}
              </ul>
            </>
          )
        )}
      </EstadoDoBloco>
    </Bloco>
  );
}

// ---- Orçamentos recentes --------------------------------------------------------------------

const ESTILO_STATUS_ORCAMENTO: Record<InicioResumoDto['orcamentosRecentes'][number]['status'], string> = {
  aprovado: 'bg-success-soft text-success',
  gerado: 'bg-accent text-accent-foreground',
  rascunho: 'bg-muted text-muted-foreground',
  recusado: 'bg-danger-soft text-danger',
  expirado: 'bg-muted text-muted-foreground',
};

const textoDaReserva = (dias: number) => (dias === 0 ? 'reserva expira hoje' : `reserva expira em ${dias} ${dias === 1 ? 'dia' : 'dias'}`);

function BlocoOrcamentos() {
  const { data, isPending, error } = useResumoInicio();
  return (
    <Bloco titulo="Orçamentos recentes" acao={<LinkDoBloco para="/orcamentos">Ver todos</LinkDoBloco>}>
      <EstadoDoBloco carregando={isPending} erro={error}>
        {data && data.orcamentosRecentes.length === 0 ? (
          <Vazio>Nenhum orçamento ainda</Vazio>
        ) : (
          <ul className="divide-y">
            {data?.orcamentosRecentes.map((o) => (
              <li key={o.id}>
                <Link to={`/orcamentos/${o.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{o.clienteNome}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      <span className="font-mono">{o.numero}</span>
                      {o.diasParaReserva !== null && ` · ${textoDaReserva(o.diasParaReserva)}`}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">{formatarReais(o.totalCentavos)}</span>
                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-medium', ESTILO_STATUS_ORCAMENTO[o.status])}>{ROTULO_STATUS_ORCAMENTO[o.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </EstadoDoBloco>
    </Bloco>
  );
}

// ---- Em manutenção --------------------------------------------------------------------------

function BlocoManutencao() {
  const { data, isPending, error } = useResumoInicio();
  return (
    <Bloco titulo="Em manutenção" subtitulo="fora de circulação">
      <EstadoDoBloco carregando={isPending} erro={error}>
        {data && data.manutencao.length === 0 ? (
          <Vazio>Nada em manutenção</Vazio>
        ) : (
          <ul className="divide-y">
            {data?.manutencao.map((m, i) => (
              <li key={`${m.codigo}-${i}`} className="flex items-center gap-3 py-2 text-sm">
                <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{m.codigo}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.nome}</span>
                  {m.detalhe && <span className="block truncate text-xs text-muted-foreground">{m.detalhe}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </EstadoDoBloco>
    </Bloco>
  );
}

/** Conteúdo de cada bloco da tela inicial, pela chave guardada no arranjo. */
export const CONTEUDO_DOS_BLOCOS: Record<BlocoInicio, () => ReactNode> = {
  contratos: () => <BlocoContratos />,
  resumo: () => <BlocoResumo />,
  grafico: () => <BlocoGrafico />,
  estoque: () => <BlocoEstoque />,
  orcamentos: () => <BlocoOrcamentos />,
  manutencao: () => <BlocoManutencao />,
};

export { ROTULO_BLOCO_INICIO };

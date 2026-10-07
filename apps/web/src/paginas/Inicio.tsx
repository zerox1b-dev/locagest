import { faixaDeVencimento, formatarDataIso, formatarReais, type ContratoResumoDto, type EmpresaDto, type Pagina } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { Building2, CalendarCheck, ScrollText, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Carregando } from '@/componentes/Carregando';
import { api } from '@/lib/api';
import { ESTILO_DA_FAIXA } from '@/lib/avisos';
import { prazoDoContrato } from '@/lib/contrato';
import { useSessao } from '@/lib/sessao';
import { cn } from '@/lib/utils';

/** Enquanto os dados da empresa estão em branco, os PDFs saem sem cabeçalho: um lembrete discreto para o administrador. */
function LembreteDaEmpresa() {
  const { usuario } = useSessao();
  const { data } = useQuery({ queryKey: ['empresa'], queryFn: () => api<EmpresaDto>('/empresa'), enabled: usuario?.perfil === 'admin' });
  if (usuario?.perfil !== 'admin' || !data || data.preenchida) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/50 px-3 py-2.5 text-sm">
      <p className="flex items-start gap-2">
        <Building2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span>Os dados da empresa ainda não foram preenchidos.</span>
      </p>
      <Button variant="outline" size="sm" render={<Link to="/configuracoes/empresa" />} nativeButton={false}>
        Preencher agora
      </Button>
    </div>
  );
}

const QUANTOS = 8;
const JANELA_A_VENCER = 30;
const JANELA_PERTO_DE_VENCER = 7;

export function Inicio() {
  const { usuario } = useSessao();
  const primeiroNome = usuario?.nome.split(' ')[0];

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Olá, {primeiroNome}</h1>
      <LembreteDaEmpresa />
      {/* Três colunas quando a tela permite; duas e depois uma conforme ela estreita. */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <PainelDeContratos
          chave="ativos"
          titulo="Contratos ativos"
          consulta="status=ativo"
          vazio="Nenhum contrato ativo"
          verTodos="/contratos?situacao=ativo"
        />
        <PainelDeContratos
          chave="a-vencer"
          titulo={`Contratos a vencer (${JANELA_A_VENCER} dias)`}
          consulta={`venceEmDias=${JANELA_A_VENCER}&venceDepoisDeDias=${JANELA_PERTO_DE_VENCER}`}
          vazio={`Nenhum contrato vence entre ${JANELA_PERTO_DE_VENCER + 1} e ${JANELA_A_VENCER} dias`}
          iconeVazio={CalendarCheck}
          verTodos="/contratos?situacao=a_vencer"
        />
        <PainelDeContratos
          chave="perto-de-vencer"
          titulo={`Perto de vencer (${JANELA_PERTO_DE_VENCER} dias ou menos)`}
          consulta={`venceEmDias=${JANELA_PERTO_DE_VENCER}`}
          vazio={`Nenhum contrato vence em ${JANELA_PERTO_DE_VENCER} dias ou menos`}
          iconeVazio={CalendarCheck}
          verTodos="/contratos?situacao=perto_de_vencer"
        />
      </div>
    </div>
  );
}

interface PropsPainel {
  chave: string;
  titulo: string;
  /** Filtro da API de contratos; a lista sai do vencimento mais próximo ao mais distante. */
  consulta: string;
  vazio: string;
  iconeVazio?: LucideIcon;
  verTodos: string;
}

/** Painel de contratos ativos (com contador), do vencimento mais próximo ao mais distante. Vencidos sem encerrar aparecem em vermelho. */
function PainelDeContratos({ chave, titulo, consulta, vazio, iconeVazio: IconeVazio = ScrollText, verTodos }: PropsPainel) {
  const { data, isPending, error } = useQuery({
    queryKey: ['contratos', 'inicio', chave],
    queryFn: () => api<Pagina<ContratoResumoDto>>(`/contratos?${consulta}&ordem=vencimento&direcao=asc&porPagina=${QUANTOS}`),
    refetchOnWindowFocus: true,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-3">
          <span>{titulo}</span>
          {data && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">{data.total}</span>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <Carregando className="py-8" />
        ) : error ? (
          <p role="alert" className="text-sm text-destructive">
            {error.message}
          </p>
        ) : data.total === 0 ? (
          <div className="flex flex-col items-center py-8 text-center">
            <IconeVazio className={cn('mb-2 size-7', IconeVazio === CalendarCheck ? 'text-success' : 'text-muted-foreground')} aria-hidden />
            <p className="text-sm font-medium">{vazio}</p>
          </div>
        ) : (
          <>
            <ul className="divide-y">
              {data.itens.map((c) => {
                const prazo = prazoDoContrato(c);
                const estilo = ESTILO_DA_FAIXA[faixaDeVencimento(c.diasParaVencer ?? 0)];
                return (
                  <li key={c.id}>
                    <Link to={`/contratos/${c.id}`} className="flex items-start gap-3 py-2.5 text-sm hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
                      <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', estilo.ponto)} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          <span className="font-mono">{c.numero}</span> · {c.clienteNome}
                        </span>
                        <span className="mt-0.5 flex items-baseline justify-between gap-2 text-xs tabular-nums">
                          <span className="min-w-0 truncate text-muted-foreground">
                            {formatarDataIso(c.vencimentoEm)} · {formatarReais(c.totalCentavos)}
                          </span>
                          {prazo && <span className={cn('shrink-0 font-medium', estilo.texto)}>{prazo.texto}</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {data.total > data.itens.length && (
              <div className="mt-3 flex items-center justify-between gap-3 border-t pt-3 text-sm">
                <span className="text-muted-foreground">
                  Mostrando {data.itens.length} de {data.total}
                </span>
                <Button variant="outline" size="sm" render={<Link to={verTodos} />} nativeButton={false}>
                  Ver todos
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

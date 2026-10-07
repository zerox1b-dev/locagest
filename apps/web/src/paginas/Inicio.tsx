import { faixaDeVencimento, formatarDataIso, formatarReais, type ContratoResumoDto, type EmpresaDto, type Pagina } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { Building2, CalendarCheck } from 'lucide-react';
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
        <span>Os dados da empresa e o logotipo ainda não foram preenchidos: orçamentos e contratos saem sem o cabeçalho da empresa.</span>
      </p>
      <Button variant="outline" size="sm" render={<Link to="/configuracoes/empresa" />} nativeButton={false}>
        Preencher agora
      </Button>
    </div>
  );
}

const JANELA_EM_DIAS = 30;
const QUANTOS = 8;

export function Inicio() {
  const { usuario } = useSessao();
  const primeiroNome = usuario?.nome.split(' ')[0];

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-semibold tracking-tight">Olá, {primeiroNome}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Veja o que precisa de atenção hoje.</p>
      <LembreteDaEmpresa />
      <div className="mt-6">
        <ContratosAVencer />
      </div>
    </div>
  );
}

/** Painel "Contratos a vencer": ativos que vencem nos próximos dias ou já venceram, do mais urgente ao menos. */
function ContratosAVencer() {
  const { data, isPending, error } = useQuery({
    queryKey: ['contratos', 'a-vencer-inicio'],
    queryFn: () => api<Pagina<ContratoResumoDto>>(`/contratos?venceEmDias=${JANELA_EM_DIAS}&ordem=vencimento&direcao=asc&porPagina=${QUANTOS}`),
    refetchOnWindowFocus: true,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-3">
          Contratos a vencer
          <span className="text-xs font-normal text-muted-foreground">Próximos {JANELA_EM_DIAS} dias e vencidos sem encerrar</span>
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
            <CalendarCheck className="mb-2 size-7 text-success" aria-hidden />
            <p className="text-sm font-medium">Nenhum contrato vence nos próximos {JANELA_EM_DIAS} dias</p>
            <p className="mt-1 text-xs text-muted-foreground">Quando algum ficar perto do vencimento, ele aparece aqui e no sino do topo.</p>
          </div>
        ) : (
          <>
            <ul className="divide-y">
              {data.itens.map((c) => {
                const prazo = prazoDoContrato(c)!;
                const estilo = ESTILO_DA_FAIXA[faixaDeVencimento(c.diasParaVencer!)];
                return (
                  <li key={c.id}>
                    <Link to={`/contratos/${c.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
                      <span className={cn('size-2.5 shrink-0 rounded-full', estilo.ponto)} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          <span className="font-mono">{c.numero}</span> · {c.clienteNome}
                        </span>
                        <span className="block text-xs text-muted-foreground tabular-nums">
                          Vencimento em {formatarDataIso(c.vencimentoEm)} · {formatarReais(c.totalCentavos)}
                        </span>
                      </span>
                      <span className={cn('shrink-0 text-xs font-medium tabular-nums', estilo.texto)}>{prazo.texto}</span>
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
                <Button variant="outline" size="sm" render={<Link to="/contratos?situacao=a_vencer" />} nativeButton={false}>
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

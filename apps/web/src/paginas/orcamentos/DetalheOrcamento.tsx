import {
  diasCobrados,
  formatarDocumento,
  formatarDataIso,
  formatarReais,
  orcamentoPodeArquivar,
  ROTULO_PERIODO,
  textoDaMeiaDiaria,
  type OrcamentoDto,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, ArrowLeft, CheckCircle2, Download, FileText, Info, LockKeyholeOpen, Loader2, Pencil, RefreshCw, ScrollText, Trash2, XCircle, FileSignature } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Carregando } from '@/componentes/Carregando';
import { Linha } from '@/componentes/Linha';
import { Confirmar } from '@/componentes/Confirmar';
import { BadgeStatus } from '@/componentes/orcamentos/BadgeStatus';
import { api, ApiError } from '@/lib/api';
import { formatarData, formatarDataHora } from '@/lib/formatar';
import { usePode } from '@/lib/permissoes';

type Acao = 'aprovar' | 'recusar' | 'liberar' | 'arquivar' | 'desarquivar' | 'excluir';

const mensagemDeErro = (e: unknown) => (e instanceof ApiError ? e.message : 'Não foi possível concluir. Tente novamente.');

const MENSAGEM_DA_ACAO: Record<Exclude<Acao, 'excluir'>, string> = {
  aprovar: 'Orçamento aprovado. O estoque está reservado.',
  recusar: 'Orçamento recusado.',
  liberar: 'Reserva liberada.',
  arquivar: 'Orçamento arquivado. Ele fica na lista de arquivados.',
  desarquivar: 'Orçamento desarquivado.',
};

export function DetalheOrcamento() {
  const { id } = useParams();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const [confirmando, setConfirmando] = useState<Acao | null>(null);

  const { data: o, isPending, error } = useQuery({
    queryKey: ['orcamento', id],
    queryFn: () => api<OrcamentoDto>(`/orcamentos/${id}`),
  });

  function depoisDeMudar() {
    void qc.invalidateQueries({ queryKey: ['orcamentos'] });
    void qc.invalidateQueries({ queryKey: ['orcamento', id] });
    void qc.invalidateQueries({ queryKey: ['historico-cliente'] });
    void qc.invalidateQueries({ queryKey: ['disponibilidade'] });
    void qc.invalidateQueries({ queryKey: ['produtos-disponiveis'] });
  }

  const gerar = useMutation({
    mutationFn: () => api<OrcamentoDto>(`/orcamentos/${id}/gerar-pdf`, { metodo: 'POST', corpo: {} }),
    onSuccess: (r) => {
      depoisDeMudar();
      toast.success(r.documentos.length > 1 ? `Nova versão do PDF gerada (v${r.documentos[0]!.versao}).` : 'PDF gerado.');
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  });

  const transicao = useMutation({
    mutationFn: (acao: Exclude<Acao, 'excluir'>) =>
      api<OrcamentoDto>(`/orcamentos/${id}/${acao === 'liberar' ? 'liberar-reserva' : acao}`, { metodo: 'POST', corpo: {} }),
    onSuccess: (_r, acao) => {
      depoisDeMudar();
      setConfirmando(null);
      toast.success(MENSAGEM_DA_ACAO[acao as Exclude<Acao, 'excluir'>]);
    },
    onError: (e) => {
      setConfirmando(null);
      toast.error(mensagemDeErro(e));
    },
  });

  const temPermissaoDeExcluir = usePode('orcamentos.excluir');
  const excluir = useMutation({
    mutationFn: () => api(`/orcamentos/${id}`, { metodo: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['orcamentos'] });
      toast.success('Orçamento excluído.');
      void navegar('/orcamentos', { replace: true });
    },
    onError: (e) => {
      setConfirmando(null);
      toast.error(mensagemDeErro(e));
    },
  });

  if (isPending) return <Carregando />;
  if (error || !o) {
    return (
      <div>
        <p role="alert" className="text-sm text-destructive">
          {error?.message ?? 'Orçamento não encontrado.'}
        </p>
        <Link to="/orcamentos" className="mt-3 inline-block text-sm underline">
          Voltar para os orçamentos
        </Link>
      </div>
    );
  }

  const dias = diasCobrados(o.inicioPrevisto, o.fimPrevisto);
  const temPdf = o.documentos.length > 0;
  const arquivado = o.arquivadoEm !== null;
  const podeEditar = !arquivado && (o.status === 'rascunho' || o.status === 'gerado' || o.status === 'expirado');
  const podeGerar = !arquivado && (o.status === 'rascunho' || o.status === 'gerado');
  const podeRecusar = !arquivado && (o.status === 'gerado' || o.status === 'aprovado' || o.status === 'expirado');
  const podeArquivar = !arquivado && orcamentoPodeArquivar(o.status, o.contrato !== null);
  // Não há exclusão direta: primeiro se arquiva, e só o orçamento arquivado pode ser excluído (com a permissão do perfil).
  const podeExcluir = arquivado && temPermissaoDeExcluir;
  const ocupado = gerar.isPending || transicao.isPending;

  return (
    <div>
      <Link to="/orcamentos" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Orçamentos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[1.75rem] leading-tight font-semibold">Orçamento {o.numero}</h1>
            <BadgeStatus status={o.status} />
            {arquivado && <Badge variant="secondary">Arquivado</Badge>}
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            <Link to={`/clientes/${o.cliente.id}`} className="font-medium text-foreground hover:underline">
              {o.cliente.nome}
            </Link>
            {' · '}
            <span className="tabular-nums">
              {formatarDataIso(o.inicioPrevisto)} a {formatarDataIso(o.fimPrevisto)} ({o.meiaDiariaDe && o.meiaDiariaAte ? `meia diária ${textoDaMeiaDiaria(o.meiaDiariaDe, o.meiaDiariaAte)}` : `${dias} ${dias === 1 ? 'dia' : 'dias'}`})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {podeArquivar && (
            <Button variant="outline" disabled={ocupado} onClick={() => transicao.mutate('arquivar')}>
              <Archive />
              Arquivar
            </Button>
          )}
          {arquivado && (
            <Button variant="outline" disabled={ocupado} onClick={() => transicao.mutate('desarquivar')}>
              <ArchiveRestore />
              Desarquivar
            </Button>
          )}
          {podeExcluir && (
            <Button variant="danger" disabled={ocupado} onClick={() => setConfirmando('excluir')}>
              <Trash2 />
              Excluir
            </Button>
          )}
          {podeRecusar && (
            <Button variant="danger" disabled={ocupado} onClick={() => setConfirmando('recusar')}>
              <XCircle />
              {o.status === 'aprovado' ? 'Cancelar aprovação' : 'Recusar'}
            </Button>
          )}
          {temPdf && (
            <Button variant="outline" render={<a href={`/api/orcamentos/${o.id}/pdf`} target="_blank" rel="noreferrer" />} nativeButton={false}>
              <Download />
              Abrir PDF
            </Button>
          )}
          {podeEditar && (
            <Button variant="outline" render={<Link to={`/orcamentos/${o.id}/editar`} />} nativeButton={false}>
              <Pencil />
              Editar
            </Button>
          )}
          {podeGerar && (
            <Button variant={o.status === 'rascunho' ? 'default' : 'outline'} disabled={ocupado} onClick={() => gerar.mutate()}>
              {gerar.isPending ? <Loader2 className="animate-spin" /> : o.status === 'rascunho' ? <FileText /> : <RefreshCw />}
              {o.status === 'rascunho' ? 'Gerar PDF' : 'Gerar PDF de novo'}
            </Button>
          )}
          {o.status === 'aprovado' &&
            (o.contrato ? (
              <Button variant="outline" render={<Link to={`/contratos/${o.contrato.id}`} />} nativeButton={false}>
                <ScrollText />
                Contrato {o.contrato.numero}
              </Button>
            ) : (
              <Button render={<Link to={`/contratos/novo?orcamentoId=${o.id}`} />} nativeButton={false}>
                <FileSignature />
                Gerar contrato
              </Button>
            ))}
          {o.status === 'gerado' && (
            <Button disabled={ocupado} onClick={() => setConfirmando('aprovar')}>
              <CheckCircle2 />
              Aprovar
            </Button>
          )}
        </div>
      </div>

      <FaixaDeSituacao o={o} aoLiberar={() => setConfirmando('liberar')} ocupado={ocupado} />

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="titulo-itens" className="min-w-0">
          <h2 id="titulo-itens" className="mb-3 text-lg font-semibold tracking-tight">
            Produtos
          </h2>
          {o.itens.length === 0 ? (
            <p className="rounded-lg border border-dashed bg-card px-4 py-8 text-center text-sm text-muted-foreground">Este rascunho ainda não tem produtos.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead>Marca</TableHead>
                    <TableHead className="text-right">Qtd.</TableHead>
                    <TableHead>Período cobrado (por unidade)</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {o.itens.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="whitespace-normal">
                        <p className="font-medium">{i.produtoNome}</p>
                        <p className="font-mono text-xs text-muted-foreground">{i.produtoPrefixo}</p>
                      </TableCell>
                      <TableCell className="text-sm whitespace-normal text-muted-foreground">{i.produtoMarca ?? '—'}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.quantidade}</TableCell>
                      <TableCell className="text-sm whitespace-normal text-muted-foreground">
                        {i.periodos.length === 0 ? (
                          <span className="text-warning">Sem período definido</span>
                        ) : (
                          <ul className="space-y-0.5">
                            {i.periodos.map((p) => (
                              <li key={p.periodo} className="tabular-nums">
                                {p.quantidade} × {formatarReais(p.valorUnitarioCentavos)} <span className="text-xs">({ROTULO_PERIODO[p.periodo].toLowerCase()})</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <p className="font-medium">{formatarReais(i.totalCentavos)}</p>
                        {i.descontoCentavos > 0 && <p className="text-xs text-muted-foreground">desconto −{formatarReais(i.descontoCentavos)}</p>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {o.observacoes && (
            <div className="mt-4 rounded-lg border bg-card px-4 py-3 text-sm">
              <p className="mb-1 text-xs text-muted-foreground">Observações</p>
              <p className="whitespace-pre-line">{o.observacoes}</p>
            </div>
          )}
        </section>

        <aside className="space-y-4" aria-label="Dados do orçamento">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Valores</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <Linha rotulo="Subtotal">
                  <span className="tabular-nums">{formatarReais(o.subtotalCentavos)}</span>
                </Linha>
                {o.descontoCentavos > 0 && (
                  <Linha rotulo="Desconto geral">
                    <span className="tabular-nums">−{formatarReais(o.descontoCentavos)}</span>
                  </Linha>
                )}
                {o.entregaCentavos > 0 && (
                  <Linha rotulo="Deslocamento de entrega e retirada">
                    <span className="tabular-nums">{formatarReais(o.entregaCentavos)}</span>
                  </Linha>
                )}
                <div className="flex items-baseline justify-between gap-4 pt-3">
                  <dt className="font-medium">Total</dt>
                  <dd className="text-2xl font-semibold tabular-nums">{formatarReais(o.totalCentavos)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Informações</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <Linha rotulo="Cliente">{o.cliente.nome}</Linha>
                <Linha rotulo="Documento">
                  <span className="font-mono tabular-nums">{formatarDocumento(o.cliente.documento)}</span>
                </Linha>
                <Linha rotulo="Válido até">
                  <span className="tabular-nums">{formatarDataIso(o.validadeAte)}</span>
                </Linha>
                <Linha rotulo="Criado por">{o.criadoPor}</Linha>
                <Linha rotulo="Criado em">{formatarData(o.criadoEm)}</Linha>
                {o.aprovadoEm && <Linha rotulo="Aprovado em">{formatarDataHora(o.aprovadoEm)}</Linha>}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">PDFs gerados</CardTitle>
            </CardHeader>
            <CardContent>
              {o.documentos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum PDF ainda.</p>
              ) : (
                <ul className="divide-y">
                  {o.documentos.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                      <div>
                        <p className="font-medium">
                          Versão {d.versao}
                          {d.atual && <span className="ml-2 rounded-sm bg-accent px-1.5 py-0.5 text-xs font-normal text-accent-foreground">atual</span>}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatarDataHora(d.geradoEm)} · {d.geradoPor}
                        </p>
                      </div>
                      <Button variant="outline" size="sm" render={<a href={`/api/documentos/${d.id}/arquivo`} target="_blank" rel="noreferrer" />} nativeButton={false}>
                        <Download />
                        Abrir
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      <Confirmar
        aberto={confirmando === 'aprovar'}
        tom="normal"
        titulo={`Aprovar o orçamento ${o.numero}?`}
        descricao="Ao aprovar, as quantidades ficam reservadas e indisponíveis para outros orçamentos no período. Sem contrato dentro do prazo da reserva, o estoque é liberado sozinho."
        rotuloConfirmar="Aprovar e reservar"
        enviando={transicao.isPending}
        aoConfirmar={() => transicao.mutate('aprovar')}
        aoFechar={() => setConfirmando(null)}
      />
      <Confirmar
        aberto={confirmando === 'recusar'}
        titulo={o.status === 'aprovado' ? 'Cancelar a aprovação?' : `Recusar o orçamento ${o.numero}?`}
        descricao={
          o.status === 'aprovado'
            ? 'O orçamento passa a recusado e o estoque reservado volta a ficar disponível.'
            : 'O orçamento passa a recusado e fica no histórico do cliente. Não dá para desfazer.'
        }
        rotuloConfirmar={o.status === 'aprovado' ? 'Cancelar aprovação' : 'Recusar'}
        enviando={transicao.isPending}
        aoConfirmar={() => transicao.mutate('recusar')}
        aoFechar={() => setConfirmando(null)}
      />
      <Confirmar
        aberto={confirmando === 'liberar'}
        titulo="Liberar a reserva agora?"
        descricao="O estoque volta a ficar disponível para outros orçamentos. O orçamento continua aprovado; ao gerar o contrato, a disponibilidade é conferida de novo."
        rotuloConfirmar="Liberar reserva"
        enviando={transicao.isPending}
        aoConfirmar={() => transicao.mutate('liberar')}
        aoFechar={() => setConfirmando(null)}
      />
      <Confirmar
        aberto={confirmando === 'excluir'}
        titulo="Excluir este orçamento?"
        descricao="O orçamento e os PDFs guardados dele são apagados de vez. Isso não pode ser desfeito. Se ele deu origem a um contrato, exclua o contrato antes."
        rotuloConfirmar="Excluir orçamento"
        enviando={excluir.isPending}
        aoConfirmar={() => excluir.mutate()}
        aoFechar={() => setConfirmando(null)}
      />
    </div>
  );
}

/** Avisa o que a situação atual significa para o estoque. */
function FaixaDeSituacao({ o, aoLiberar, ocupado }: { o: OrcamentoDto; aoLiberar(): void; ocupado: boolean }) {
  if (o.status === 'aprovado') {
    return o.reserva.ativa ? (
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-success/30 bg-success-soft px-3 py-2.5 text-sm">
        <p className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          <span>
            Estoque <strong>reservado até {formatarDataIso(o.reserva.ate!)}</strong>.
          </span>
        </p>
        <Button variant="outline" size="sm" disabled={ocupado} onClick={aoLiberar}>
          <LockKeyholeOpen />
          Liberar reserva
        </Button>
      </div>
    ) : (
      <div className="mt-5 flex items-start gap-2 rounded-md border bg-muted/50 px-3 py-2.5 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        {o.contrato && o.reserva.liberadaEm ? (
          <p>
            O contrato{' '}
            <Link to={`/contratos/${o.contrato.id}`} className="font-medium underline underline-offset-2">
              {o.contrato.numero}
            </Link>{' '}
            assumiu a reserva: o estoque agora é segurado por ele.
          </p>
        ) : (
          <p>
            {o.reserva.liberadaEm ? 'A reserva foi liberada.' : `A reserva terminou em ${formatarDataIso(o.reserva.ate!)}.`}
          </p>
        )}
      </div>
    );
  }
  if (o.status === 'expirado') {
    return (
      <div className="mt-5 flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        <p>A validade ({formatarDataIso(o.validadeAte)}) passou.</p>
      </div>
    );
  }
  return null;
}

import {
  descreverCaucao,
  descreverJuros,
  descreverMulta,
  contratoPodeArquivar,
  textoDaMeiaDiaria,
  diasCobrados,
  formatarDataIso,
  formatarDocumento,
  formatarReais,
  ROTULO_PERIODO,
  type ContratoDto,
  type DocumentoContratoDto,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, ArrowLeft, CheckCircle2, Download, FilePlus2, FileText, Info, Loader2, Pencil, PlayCircle, RefreshCw, Repeat2, Trash2, TriangleAlert, XCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { Linha } from '@/componentes/Linha';
import { BadgeStatusContrato } from '@/componentes/contratos/BadgeStatusContrato';
import { api, ApiError } from '@/lib/api';
import { prazoDoContrato, proximoPasso } from '@/lib/contrato';
import { formatarData, formatarDataHora } from '@/lib/formatar';
import { cn } from '@/lib/utils';
import { DialogoEncerrar } from './DialogoEncerrar';
import { DialogoRenovar } from './DialogoRenovar';
import { usePode } from '@/lib/permissoes';

type Acao = 'ativar' | 'cancelar' | 'excluir' | 'encerrar' | 'renovar';

const mensagemDeErro = (e: unknown) => (e instanceof ApiError ? e.message : 'Não foi possível concluir. Tente novamente.');
const TIPOS_ANEXO = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const TAMANHO_AMIGAVEL = (bytes: number | null) => (bytes === null ? '' : bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export function DetalheContrato() {
  const { id } = useParams();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const [acao, setAcao] = useState<Acao | null>(null);
  const entradaArquivo = useRef<HTMLInputElement>(null);

  const { data: c, isPending, error } = useQuery({
    queryKey: ['contrato', id],
    queryFn: () => api<ContratoDto>(`/contratos/${id}`),
  });

  function depoisDeMudar(novo?: ContratoDto) {
    if (novo) qc.setQueryData(['contrato', id], novo);
    for (const chave of ['contratos', 'orcamentos', 'orcamento', 'historico-cliente', 'disponibilidade', 'produtos-disponiveis']) {
      void qc.invalidateQueries({ queryKey: [chave] });
    }
  }

  const gerar = useMutation({
    mutationFn: () => api<ContratoDto>(`/contratos/${id}/gerar-pdf`, { metodo: 'POST', corpo: {} }),
    onSuccess: (r) => {
      depoisDeMudar(r);
      toast.success(`Nova versão do PDF gerada (v${r.pdfs[0]!.versao}).`);
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  });

  const transicao = useMutation({
    mutationFn: (a: 'ativar' | 'cancelar' | 'arquivar' | 'desarquivar') => api<ContratoDto>(`/contratos/${id}/${a}`, { metodo: 'POST', corpo: {} }),
    onSuccess: (r, a) => {
      depoisDeMudar(r);
      setAcao(null);
      toast.success(
        a === 'ativar'
          ? 'Contrato ativado. Ele agora gera avisos de vencimento.'
          : a === 'cancelar'
            ? 'Contrato cancelado. O estoque foi liberado.'
            : a === 'arquivar'
              ? 'Contrato arquivado. Ele fica na lista de arquivados.'
              : 'Contrato desarquivado.',
      );
    },
    onError: (e) => {
      setAcao(null);
      toast.error(mensagemDeErro(e));
    },
  });

  const temPermissaoDeExcluir = usePode('contratos.excluir');
  const excluir = useMutation({
    mutationFn: () => api(`/contratos/${id}`, { metodo: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['contratos'] });
      toast.success('Contrato excluído.');
      void navegar('/contratos', { replace: true });
    },
    onError: (e) => {
      setAcao(null);
      toast.error(mensagemDeErro(e));
    },
  });

  const anexar = useMutation({
    mutationFn: async (arquivo: File) => {
      // O próprio arquivo vai no corpo da requisição; o nome original segue num cabeçalho.
      const res = await fetch(`/api/contratos/${id}/assinado`, {
        method: 'PUT',
        headers: { 'content-type': arquivo.type, 'x-nome-arquivo': encodeURIComponent(arquivo.name) },
        body: arquivo,
        credentials: 'same-origin',
      });
      const dados = (await res.json().catch(() => null)) as (ContratoDto & { erro?: string }) | null;
      if (!res.ok) throw new Error(dados?.erro ?? 'Não foi possível anexar o arquivo.');
      return dados as ContratoDto;
    },
    onSuccess: (r, arquivo) => {
      const ativou = c?.status === 'gerado';
      depoisDeMudar(r);
      toast.success(ativou ? `${arquivo.name} anexado. O contrato está ativo.` : `${arquivo.name} anexado.`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível anexar o arquivo.'),
  });

  function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    if (!TIPOS_ANEXO.includes(arquivo.type)) return void toast.error('Envie o contrato assinado em PDF ou imagem (JPG, PNG ou WebP).');
    anexar.mutate(arquivo);
  }

  if (isPending) return <Carregando />;
  if (error || !c) {
    return (
      <div>
        <p role="alert" className="text-sm text-destructive">
          {error?.message ?? 'Contrato não encontrado.'}
        </p>
        <Link to="/contratos" className="mt-3 inline-block text-sm underline">
          Voltar para os contratos
        </Link>
      </div>
    );
  }

  const dias = diasCobrados(c.inicioEm, c.vencimentoEm);
  const prazo = prazoDoContrato(c);
  const rascunho = c.status === 'rascunho';
  const gerado = c.status === 'gerado';
  const ativo = c.status === 'ativo';
  const temPdf = c.pdfs.length > 0;
  const temAssinado = c.assinados.length > 0;
  const podeCancelar = (rascunho && temPdf) || gerado || ativo;
  const podeAnexar = gerado || ativo || c.status === 'encerrado';
  const arquivado = c.arquivadoEm !== null;
  // Não há exclusão direta: primeiro se arquiva, e só o contrato arquivado pode ser excluído (com a permissão do perfil).
  const podeExcluir = arquivado && temPermissaoDeExcluir;
  const podeArquivar = !arquivado && contratoPodeArquivar(c.status);
  const ocupado = gerar.isPending || transicao.isPending || anexar.isPending;

  const multa = descreverMulta(c.condicoes.multaTipo, c.condicoes.multaValor);
  const juros = descreverJuros(c.condicoes.jurosMoraBp);
  const caucao = descreverCaucao(c.condicoes.caucaoCentavos);
  const temCondicoes = c.condicoes.retiradaHora || multa || juros || caucao || c.condicoes.caucaoCondicoes || c.condicoes.condicoesExtras || c.condicoes.observacoes;

  return (
    <div>
      <Link to="/contratos" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Contratos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[1.75rem] leading-tight font-semibold">Contrato {c.numero}</h1>
            <BadgeStatusContrato status={c.status} />
            {arquivado && <Badge variant="secondary">Arquivado</Badge>}
            {prazo && (
              <span className={cn('text-sm font-medium', prazo.tom === 'perigo' ? 'text-danger' : prazo.tom === 'aviso' ? 'text-warning' : 'text-muted-foreground')}>{prazo.texto}</span>
            )}
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            <Link to={`/clientes/${c.cliente.id}`} className="font-medium text-foreground hover:underline">
              {c.cliente.nome}
            </Link>
            {' · '}
            <span className="tabular-nums">
              {formatarDataIso(c.inicioEm)} a {formatarDataIso(c.vencimentoEm)} ({c.meiaDiariaDe && c.meiaDiariaAte ? `meia diária ${textoDaMeiaDiaria(c.meiaDiariaDe, c.meiaDiariaAte)}` : `${dias} ${dias === 1 ? 'dia' : 'dias'}`})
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
            <Button variant="danger" disabled={ocupado} onClick={() => setAcao('excluir')}>
              <Trash2 />
              Excluir
            </Button>
          )}
          {podeCancelar && (
            <Button variant="danger" disabled={ocupado} onClick={() => setAcao('cancelar')}>
              <XCircle />
              Cancelar contrato
            </Button>
          )}
          {ativo && (
            <Button variant="outline" disabled={ocupado} onClick={() => setAcao('renovar')}>
              <Repeat2 />
              Renovar
            </Button>
          )}
          {temPdf && (
            <Button variant="outline" render={<a href={`/api/contratos/${c.id}/pdf`} target="_blank" rel="noreferrer" />} nativeButton={false}>
              <Download />
              Abrir PDF
            </Button>
          )}
          {temAssinado && (
            <Button variant="outline" render={<a href={`/api/contratos/${c.id}/assinado`} target="_blank" rel="noreferrer" />} nativeButton={false}>
              <Download />
              Abrir assinado
            </Button>
          )}
          {podeAnexar && (
            <>
              <input
                ref={entradaArquivo}
                type="file"
                accept={TIPOS_ANEXO.join(',')}
                className="sr-only"
                aria-label="Escolher o contrato assinado"
                tabIndex={-1}
                onChange={(e) => {
                  escolherArquivo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <Button variant={gerado ? 'default' : 'outline'} disabled={ocupado} onClick={() => entradaArquivo.current?.click()}>
                {anexar.isPending ? <Loader2 className="animate-spin" /> : <FilePlus2 />}
                Anexar PDF assinado
              </Button>
            </>
          )}
          {(rascunho || gerado) && (
            <Button variant="outline" render={<Link to={`/contratos/${c.id}/editar?passo=${rascunho ? proximoPasso(c) : 1}`} />} nativeButton={false}>
              {rascunho ? <PlayCircle /> : <Pencil />}
              {rascunho ? 'Continuar o passo a passo' : 'Editar'}
            </Button>
          )}
          {gerado && (
            <Button variant="outline" disabled={ocupado} onClick={() => gerar.mutate()}>
              {gerar.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Gerar PDF de novo
            </Button>
          )}
          {gerado && (
            <Button disabled={ocupado} onClick={() => setAcao('ativar')}>
              <CheckCircle2 />
              Ativar contrato
            </Button>
          )}
          {ativo && (
            <Button disabled={ocupado} onClick={() => setAcao('encerrar')}>
              <CheckCircle2 />
              Encerrar (devolvido)
            </Button>
          )}
        </div>
      </div>

      <FaixaDeSituacao c={c} />

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="titulo-itens">
            <h2 id="titulo-itens" className="mb-3 text-lg font-semibold tracking-tight">
              Equipamentos
            </h2>
            {c.itens.length === 0 ? (
              <p className="rounded-lg border border-dashed bg-card px-4 py-8 text-center text-sm text-muted-foreground">Este rascunho ainda não tem equipamentos.</p>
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
                    {c.itens.map((i) => (
                      <TableRow key={i.id}>
                        <TableCell className="whitespace-normal">
                          <p className="font-medium">{i.produtoNome}</p>
                          <p className="font-mono text-xs text-muted-foreground">{i.produtoPrefixo}</p>
                          {i.controle === 'unidade' && (
                            <ul className="mt-1.5 flex flex-wrap gap-1">
                              {i.unidades.length === 0 && <li className="text-xs text-warning">Nenhuma unidade escolhida</li>}
                              {i.unidades.map((u) => (
                                <li key={u.id} className="rounded border bg-muted/50 px-1.5 py-0.5 text-xs">
                                  <span className="font-mono">{u.codigo}</span>
                                  {u.patrimonio && <span className="text-muted-foreground"> · {u.patrimonio}</span>}
                                </li>
                              ))}
                            </ul>
                          )}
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
          </section>

          {c.renovacoes.length > 0 && (
            <section aria-labelledby="titulo-renovacoes">
              <h2 id="titulo-renovacoes" className="mb-3 text-lg font-semibold tracking-tight">
                Renovações
              </h2>
              <ul className="divide-y rounded-lg border bg-card">
                {c.renovacoes.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm">
                    <div>
                      <p className="font-medium tabular-nums">
                        {formatarDataIso(r.vencimentoAnterior)} → {formatarDataIso(r.vencimentoNovo)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatarDataHora(r.criadoEm)} · {r.criadoPor}
                        {r.observacoes ? ` · ${r.observacoes}` : ''}
                      </p>
                    </div>
                    <span className="tabular-nums">{r.valorCentavos > 0 ? `+ ${formatarReais(r.valorCentavos)}` : 'sem cobrança extra'}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-4" aria-label="Dados do contrato">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Valores</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <Linha rotulo="Subtotal">
                  <span className="tabular-nums">{formatarReais(c.subtotalCentavos)}</span>
                </Linha>
                {c.descontoCentavos > 0 && (
                  <Linha rotulo="Desconto geral">
                    <span className="tabular-nums">−{formatarReais(c.descontoCentavos)}</span>
                  </Linha>
                )}
                {c.entregaCentavos > 0 && (
                  <Linha rotulo="Deslocamento de entrega e retirada">
                    <span className="tabular-nums">{formatarReais(c.entregaCentavos)}</span>
                  </Linha>
                )}
                <div className="flex items-baseline justify-between gap-4 pt-3">
                  <dt className="font-medium">Total</dt>
                  <dd className="text-2xl font-semibold tabular-nums">{formatarReais(c.totalCentavos)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {temCondicoes && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Condições</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="divide-y">
                  {c.condicoes.retiradaHora && <Linha rotulo="Retirada do material">{formatarDataIso(c.inicioEm)} às {c.condicoes.retiradaHora}</Linha>}
                  {multa && <Linha rotulo="Multa por atraso">{multa}</Linha>}
                  {juros && <Linha rotulo="Juros de mora">{juros}</Linha>}
                  {caucao && <Linha rotulo="Caução">{caucao}</Linha>}
                  {c.condicoes.caucaoCondicoes && <Linha rotulo="Devolução da caução">{c.condicoes.caucaoCondicoes}</Linha>}
                  {c.condicoes.condicoesExtras && <Linha rotulo="Outras condições">{c.condicoes.condicoesExtras}</Linha>}
                  {c.condicoes.observacoes && <Linha rotulo="Observações">{c.condicoes.observacoes}</Linha>}
                </dl>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Informações</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <Linha rotulo="Cliente">{c.cliente.nome}</Linha>
                <Linha rotulo="Documento">
                  <span className="font-mono tabular-nums">{formatarDocumento(c.cliente.documento)}</span>
                </Linha>
                {c.orcamento && (
                  <Linha rotulo="Orçamento">
                    <Link to={`/orcamentos/${c.orcamento.id}`} className="hover:underline">
                      {c.orcamento.numero}
                    </Link>
                  </Linha>
                )}
                {c.modelo && (
                  <Linha rotulo="Modelo">
                    {c.modelo.nome}
                  </Linha>
                )}
                <Linha rotulo="Criado por">{c.criadoPor}</Linha>
                <Linha rotulo="Criado em">{formatarData(c.criadoEm)}</Linha>
                {c.geradoEm && <Linha rotulo="PDF gerado em">{formatarDataHora(c.geradoEm)}</Linha>}
                {c.ativadoEm && (
                  <Linha rotulo="Ativado em">
                    {formatarDataHora(c.ativadoEm)}
                    <span className="block text-xs font-normal text-muted-foreground">{c.ativadoVia === 'pdf_assinado' ? 'ao anexar o PDF assinado' : 'pelo botão Ativar'}</span>
                  </Linha>
                )}
                {c.encerradoEm && <Linha rotulo="Encerrado em">{formatarDataHora(c.encerradoEm)}</Linha>}
                {c.canceladoEm && <Linha rotulo="Cancelado em">{formatarDataHora(c.canceladoEm)}</Linha>}
              </dl>
            </CardContent>
          </Card>

          <Documentos titulo="PDFs do contrato (sem assinatura)" vazio="Nenhum PDF ainda. Cada geração cria uma versão nova e as anteriores ficam aqui." documentos={c.pdfs} />
          <Documentos titulo="PDFs assinados" vazio="Nenhum anexo ainda. Anexar o PDF assinado ativa o contrato; cada anexo vira uma versão nova." documentos={c.assinados} />
        </aside>
      </div>

      <Confirmar
        aberto={acao === 'ativar'}
        tom="normal"
        titulo={`Ativar o contrato ${c.numero}?`}
        descricao="Use depois que o contrato foi assinado fora do sistema. Contrato ativo gera aviso de vencimento. Se preferir, anexar o PDF assinado também ativa."
        rotuloConfirmar="Ativar contrato"
        enviando={transicao.isPending}
        aoConfirmar={() => transicao.mutate('ativar')}
        aoFechar={() => setAcao(null)}
      />
      <Confirmar
        aberto={acao === 'cancelar'}
        titulo={`Cancelar o contrato ${c.numero}?`}
        descricao="O contrato passa a cancelado, fica no histórico do cliente e o estoque volta a ficar disponível. Não dá para desfazer."
        rotuloConfirmar="Cancelar contrato"
        enviando={transicao.isPending}
        aoConfirmar={() => transicao.mutate('cancelar')}
        aoFechar={() => setAcao(null)}
      />
      <Confirmar
        aberto={acao === 'excluir'}
        titulo="Excluir este contrato?"
        descricao="O contrato e os PDFs guardados dele (sem assinatura e assinados) são apagados de vez. Isso não pode ser desfeito."
        rotuloConfirmar="Excluir contrato"
        enviando={excluir.isPending}
        aoConfirmar={() => excluir.mutate()}
        aoFechar={() => setAcao(null)}
      />
      {acao === 'encerrar' && <DialogoEncerrar contrato={c} aberto aoFechar={() => setAcao(null)} />}
      {acao === 'renovar' && <DialogoRenovar contrato={c} aberto aoFechar={() => setAcao(null)} />}
    </div>
  );
}

function Documentos({ titulo, vazio, documentos }: { titulo: string; vazio: string; documentos: DocumentoContratoDto[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{titulo}</CardTitle>
      </CardHeader>
      <CardContent>
        {documentos.length === 0 ? (
          <p className="text-sm text-muted-foreground">{vazio}</p>
        ) : (
          <ul className="divide-y">
            {documentos.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-medium">
                    Versão {d.versao}
                    {d.atual && <span className="ml-2 rounded-sm bg-accent px-1.5 py-0.5 text-xs font-normal text-accent-foreground">atual</span>}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatarDataHora(d.geradoEm)} · {d.geradoPor}
                    {d.tamanhoBytes ? ` · ${TAMANHO_AMIGAVEL(d.tamanhoBytes)}` : ''}
                  </p>
                  {d.nomeOriginal && <p className="truncate text-xs text-muted-foreground">{d.nomeOriginal}</p>}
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
  );
}

/** Avisa o que a situação atual significa para o estoque e qual é o próximo passo. */
function FaixaDeSituacao({ c }: { c: ContratoDto }) {
  const periodo = `${formatarDataIso(c.inicioEm)} a ${formatarDataIso(c.vencimentoEm)}`;
  if (c.status === 'rascunho') {
    return c.pendencias.length > 0 ? (
      <div className="mt-5 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm">
        <p className="mb-1 flex items-center gap-2 font-medium text-warning">
          <TriangleAlert className="size-4" aria-hidden />
          Falta para gerar o PDF:
        </p>
        <ul className="ml-6 list-disc space-y-0.5">
          {c.pendencias.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    ) : (
      <Faixa icone={<FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />}>
        Rascunho pronto: falta gerar o PDF.
      </Faixa>
    );
  }
  if (c.status === 'gerado') {
    return (
      <Faixa tom="sucesso" icone={<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />}>
        Estoque <strong>reservado de {periodo}</strong>.
      </Faixa>
    );
  }
  if (c.status === 'ativo' && c.vencido) {
    const atraso = Math.abs(c.diasParaVencer ?? 0);
    return (
      <Faixa tom="perigo" icone={<TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />}>
        Vencido há {atraso} {atraso === 1 ? 'dia' : 'dias'}.
      </Faixa>
    );
  }
  if (c.status === 'ativo') return null;
  return (
    <Faixa icone={<Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />}>
      {c.status === 'encerrado' ? 'Contrato encerrado: o estoque foi liberado.' : 'Contrato cancelado: o estoque foi liberado.'}
    </Faixa>
  );
}

function Faixa({ icone, children, tom }: { icone: React.ReactNode; children: React.ReactNode; tom?: 'sucesso' | 'perigo' }) {
  return (
    <div
      className={cn(
        'mt-5 flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm',
        tom === 'sucesso' ? 'border-success/30 bg-success-soft' : tom === 'perigo' ? 'border-danger/30 bg-danger-soft' : 'bg-muted/50',
      )}
    >
      {icone}
      <p>{children}</p>
    </div>
  );
}

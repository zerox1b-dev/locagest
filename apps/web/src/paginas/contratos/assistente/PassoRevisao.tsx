import {
  descreverCaucao,
  descreverJuros,
  descreverMulta,
  diasCobrados,
  formatarDataIso,
  formatarDocumento,
  formatarReais,
  ROTULO_PERIODO,
  type ContratoDto,
  type PreviaModeloDto,
  nomeComMarca,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, FileText, Info, Loader2, TriangleAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Carregando } from '@/componentes/Carregando';
import { Linha } from '@/componentes/Linha';
import { api, ApiError } from '@/lib/api';

interface Props {
  contrato: ContratoDto;
  irParaPasso(passo: number): void;
}

/** Em que passo se corrige cada pendência (a mensagem vem do servidor). */
function passoDaPendencia(texto: string): number {
  if (/modelo/i.test(texto)) return 2;
  if (/condi/i.test(texto)) return 3;
  return 1;
}

/** Passo 5: confere tudo, vê o contrato como vai sair e gera o PDF (é aqui que o estoque fica seguro). */
export function PassoRevisao({ contrato: c, irParaPasso }: Props) {
  const navegar = useNavigate();
  const qc = useQueryClient();
  const pronto = c.pendencias.length === 0;
  const dias = diasCobrados(c.inicioEm, c.vencimentoEm);

  const previa = useQuery({
    queryKey: ['previa-contrato', c.id, c.atualizadoEm],
    queryFn: () => api<PreviaModeloDto>(`/contratos/${c.id}/previa`),
    enabled: pronto,
    staleTime: Infinity,
  });

  const gerar = useMutation({
    mutationFn: () => api<ContratoDto>(`/contratos/${c.id}/gerar-pdf`, { metodo: 'POST', corpo: {} }),
    onSuccess: (r) => {
      qc.setQueryData(['contrato', String(r.id)], r);
      for (const chave of ['contratos', 'orcamentos', 'orcamento', 'historico-cliente', 'disponibilidade', 'produtos-disponiveis']) {
        void qc.invalidateQueries({ queryKey: [chave] });
      }
      toast.success(`Contrato ${r.numero} gerado. O estoque está reservado até o vencimento.`);
      void navegar(`/contratos/${r.id}`);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Não foi possível gerar o contrato. Tente novamente.'),
  });

  const multa = descreverMulta(c.condicoes.multaTipo, c.condicoes.multaValor);
  const juros = descreverJuros(c.condicoes.jurosMoraBp);
  const caucao = descreverCaucao(c.condicoes.caucaoCentavos);

  return (
    <div>
      {c.pendencias.length > 0 && (
        <div role="alert" className="mb-5 rounded-md border border-warning/40 bg-warning-soft px-3 py-3 text-sm">
          <p className="mb-1.5 flex items-center gap-2 font-medium text-warning">
            <TriangleAlert className="size-4" aria-hidden />O que falta para gerar o contrato
          </p>
          <ul className="space-y-1">
            {c.pendencias.map((p) => (
              <li key={p}>
                {p}{' '}
                <button type="button" className="font-medium underline underline-offset-2" onClick={() => irParaPasso(passoDaPendencia(p))}>
                  Corrigir
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {c.avisos.map((a) => (
        <div key={a} className="mb-5 flex items-start gap-2 rounded-md border bg-muted/50 px-3 py-2.5 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p>{a}</p>
        </div>
      ))}

      <div className="grid items-start gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Resumo</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y text-sm">
                <Linha rotulo="Cliente">
                  {c.cliente.nome}
                  <span className="block font-mono text-xs font-normal text-muted-foreground tabular-nums">{formatarDocumento(c.cliente.documento)}</span>
                </Linha>
                <Linha rotulo="Período">
                  <span className="tabular-nums">
                    {formatarDataIso(c.inicioEm)} a {formatarDataIso(c.vencimentoEm)}
                  </span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {dias} {dias === 1 ? 'dia' : 'dias'}{c.inicioEm === c.vencimentoEm ? '' : ' (o dia da devolução não é cobrado)'}
                  </span>
                </Linha>
                <Linha rotulo="Modelo">{c.modelo?.nome ?? '—'}</Linha>
                <Linha rotulo="Multa">{multa ?? 'Não consta'}</Linha>
                <Linha rotulo="Juros">{juros ?? 'Não consta'}</Linha>
                <Linha rotulo="Caução">{caucao ?? 'Não consta'}</Linha>
                <div className="flex items-baseline justify-between gap-4 pt-3">
                  <dt className="font-medium">Total</dt>
                  <dd className="text-xl font-semibold tabular-nums">{formatarReais(c.totalCentavos)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Equipamentos</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {c.itens.map((i) => (
                  <li key={i.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">
                        {i.quantidade} × {nomeComMarca(i.produtoNome, i.produtoMarca)}
                      </span>
                      <span className="tabular-nums">{formatarReais(i.totalCentavos)}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {i.periodos.map((p) => `${p.quantidade} ${ROTULO_PERIODO[p.periodo].toLowerCase()}`).join(' + ') || 'Sem período'}
                    </p>
                    {i.controle === 'unidade' && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {i.unidades.length === 0
                          ? 'Nenhuma unidade escolhida'
                          : i.unidades.map((u) => (u.patrimonio ? `${u.codigo} (patrimônio ${u.patrimonio})` : u.codigo)).join(', ')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              Como o contrato vai sair
              {previa.data && previa.data.problemas.length === 0 && (
                <span className="flex items-center gap-1 text-xs font-normal text-success">
                  <CircleCheck className="size-3.5" aria-hidden />
                  Sem avisos
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!pronto ? (
              <p className="py-16 text-center text-sm text-muted-foreground">Resolva o que falta ao lado para ver o contrato.</p>
            ) : previa.isPending ? (
              <Carregando />
            ) : previa.error ? (
              <p role="alert" className="text-sm text-destructive">
                {previa.error.message}
              </p>
            ) : (
              <>
                {previa.data.problemas.length > 0 && (
                  <p role="alert" className="mb-3 text-sm text-destructive">
                    O texto do modelo tem avisos (linha {previa.data.problemas[0]!.linha}: {previa.data.problemas[0]!.mensagem}). Corrija em "Modelos de contrato".
                  </p>
                )}
                <iframe title="Pré-visualização do contrato" sandbox="" srcDoc={previa.data.html} className="h-[70vh] w-full rounded-md border bg-muted" />
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <BarraSalvar className="mt-5" resumo={<span className="text-muted-foreground">Ao gerar, o estoque fica reservado de {formatarDataIso(c.inicioEm)} a {formatarDataIso(c.vencimentoEm)}.</span>}>
        <Button type="button" variant="outline" onClick={() => irParaPasso(4)}>
          Voltar
        </Button>
        <Button type="button" disabled={!pronto || gerar.isPending || (previa.data?.problemas.length ?? 0) > 0} onClick={() => gerar.mutate()}>
          {gerar.isPending ? <Loader2 className="animate-spin" /> : <FileText />}
          Gerar contrato (PDF)
        </Button>
      </BarraSalvar>
    </div>
  );
}

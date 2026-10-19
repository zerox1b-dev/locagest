import {
  condicoesPadrao,
  descreverCaucao,
  descreverJuros,
  descreverMulta,
  HORAS_RETIRADA,
  formatarReais,
  percentualDoValor,
  formatarPercentualBp,
  type ContratoDto,
  type PadroesCondicoes,
} from '@locagest/shared';
import { Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Campo } from '@/componentes/Campo';
import { CampoDinheiro } from '@/componentes/CampoDinheiro';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { formParaCondicoes, type CondicoesForm } from '@/lib/contrato';

interface Props {
  contrato: ContratoDto;
  padroes: PadroesCondicoes;
  valor: CondicoesForm;
  aoMudar(valor: CondicoesForm): void;
  erros: Record<string, string>;
  salvando: boolean;
  aoVoltar(): void;
  aoSalvar(): void;
}

const HORAS: OpcaoSeletor<string>[] = [
  { value: 'nenhuma', label: 'Não informar' },
  ...HORAS_RETIRADA.map((h) => ({ value: h, label: h })),
];

const TIPOS_MULTA: OpcaoSeletor<CondicoesForm['multaTipo']>[] = [
  { value: 'percentual', label: 'Percentual do valor do contrato' },
  { value: 'valor', label: 'Valor fixo em reais' },
  { value: 'nenhuma', label: 'Sem multa' },
];

/** Passo 3: multa por atraso, juros de mora, caução e outras condições (tudo opcional). */
export function PassoCondicoes({ contrato, padroes, valor, aoMudar, erros, salvando, aoVoltar, aoSalvar }: Props) {
  const mudar = (parte: Partial<CondicoesForm>) => aoMudar({ ...valor, ...parte });
  const { condicoes } = formParaCondicoes(valor);
  const sugerida = condicoesPadrao(padroes, contrato.totalCentavos);

  const multa = descreverMulta(condicoes.multaTipo, condicoes.multaValor);
  const juros = descreverJuros(condicoes.jurosMoraBp);
  const caucao = descreverCaucao(condicoes.caucaoCentavos);

  return (
    <div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader>
            <CardTitle>Retirada, multa, juros e caução</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Campo id="retirada-hora" rotulo="Horário da retirada do material (de hora em hora)" erro={erros.retiradaHora}>
                <div className="max-w-48">
                  <Seletor id="retirada-hora" valor={valor.retiradaHora} opcoes={HORAS} aoMudar={(retiradaHora) => mudar({ retiradaHora })} />
                </div>
              </Campo>

              <div className="grid gap-4 sm:grid-cols-2">
                <Campo id="multa-tipo" rotulo="Multa por atraso na devolução" erro={erros.multaTipo}>
                  <Seletor id="multa-tipo" valor={valor.multaTipo} opcoes={TIPOS_MULTA} aoMudar={(multaTipo) => mudar({ multaTipo })} />
                </Campo>
                {valor.multaTipo === 'percentual' && (
                  <Campo id="multa-percentual" rotulo="Percentual da multa" erro={erros.multaValor}>
                    <div className="relative">
                      <Input
                        id="multa-percentual"
                        inputMode="decimal"
                        className="pr-8 tabular-nums"
                        value={valor.multaPercentual}
                        onChange={(e) => mudar({ multaPercentual: e.target.value })}
                        aria-invalid={!!erros.multaValor}
                      />
                      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground">%</span>
                    </div>
                  </Campo>
                )}
                {valor.multaTipo === 'valor' && (
                  <Campo id="multa-valor" rotulo="Valor da multa" erro={erros.multaValor}>
                    <CampoDinheiro id="multa-valor" valor={valor.multaValor} aoMudar={(multaValor) => mudar({ multaValor })} invalido={!!erros.multaValor} />
                  </Campo>
                )}
              </div>

              <Campo id="juros" rotulo="Juros de mora ao mês" erro={erros.jurosMoraBp}>
                <div className="relative max-w-48">
                  <Input id="juros" inputMode="decimal" className="pr-8 tabular-nums" value={valor.juros} onChange={(e) => mudar({ juros: e.target.value })} aria-invalid={!!erros.jurosMoraBp} />
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground">% ao mês</span>
                </div>
              </Campo>

              <div className="grid gap-4 sm:grid-cols-2">
                <Campo id="caucao" rotulo="Caução" erro={erros.caucaoCentavos}>
                  <div className="flex gap-2">
                    <CampoDinheiro id="caucao" valor={valor.caucao} aoMudar={(caucao) => mudar({ caucao })} invalido={!!erros.caucaoCentavos} />
                    {padroes.caucaoPercentualBp > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Usar o valor sugerido"
                        title={`Sugestão: ${formatarPercentualBp(padroes.caucaoPercentualBp)} do contrato = ${formatarReais(percentualDoValor(contrato.totalCentavos, padroes.caucaoPercentualBp))}`}
                        onClick={() => mudar({ caucao: sugerida.caucaoCentavos })}
                      >
                        <RotateCcw />
                      </Button>
                    )}
                  </div>
                </Campo>
              </div>

              <Campo id="caucao-condicoes" rotulo="Como a caução é devolvida" erro={erros.caucaoCondicoes}>
                <Textarea id="caucao-condicoes" rows={2} value={valor.caucaoCondicoes} onChange={(e) => mudar({ caucaoCondicoes: e.target.value })} />
              </Campo>

              <Campo id="extras" rotulo="Outras condições" erro={erros.condicoesExtras}>
                <Textarea id="extras" rows={3} value={valor.condicoesExtras} onChange={(e) => mudar({ condicoesExtras: e.target.value })} />
              </Campo>

              <Campo id="observacoes" rotulo="Observações" erro={erros.observacoes}>
                <Textarea id="observacoes" rows={3} value={valor.observacoes} onChange={(e) => mudar({ observacoes: e.target.value })} />
              </Campo>
            </FieldGroup>
          </CardContent>
        </Card>

        <aside className="xl:sticky xl:top-6" aria-label="Como fica no contrato">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Como vai aparecer</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y text-sm">
                <Linha rotulo="Multa por atraso">{multa}</Linha>
                <Linha rotulo="Juros de mora">{juros}</Linha>
                <Linha rotulo="Caução">{caucao}</Linha>
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">
                O que ficar em branco some do texto do contrato. Os valores sugeridos vêm dos padrões do sistema (multa {formatarPercentualBp(padroes.multaPercentualBp)}, juros {formatarPercentualBp(padroes.jurosMoraBp)} ao mês e caução de{' '}
                {formatarPercentualBp(padroes.caucaoPercentualBp)} do contrato).
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>

      <BarraSalvar className="mt-5">
        <Button type="button" variant="outline" onClick={aoVoltar}>
          Voltar
        </Button>
        <Button type="button" disabled={salvando} onClick={aoSalvar}>
          {salvando && <Loader2 className="animate-spin" />}
          Salvar e continuar
        </Button>
      </BarraSalvar>
    </div>
  );
}

function Linha({ rotulo, children }: { rotulo: string; children: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{children ?? <span className="font-normal text-muted-foreground">Não consta</span>}</dd>
    </div>
  );
}

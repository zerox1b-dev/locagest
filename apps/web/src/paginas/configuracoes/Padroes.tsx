import {
  bpParaCampo,
  interpretarMarcos,
  PADROES_DE_INSTALACAO,
  percentualParaBp,
  salvarPadroesSchema,
  type ConfiguracoesDto,
  type PadroesDto,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Campo } from '@/componentes/Campo';
import { Carregando } from '@/componentes/Carregando';
import { api, ApiError } from '@/lib/api';
import { teclasDoFormulario } from '@/lib/formulario';

/** Como a tela edita os padrões: percentuais e marcos em texto, o resto em texto de número. */
interface FormPadroes {
  validadeOrcamentoDias: string;
  reservaDiasAposAprovar: string;
  multa: string;
  juros: string;
  caucao: string;
  marcos: string;
  prefixoOrcamento: string;
  prefixoContrato: string;
}

const paraForm = (p: PadroesDto): FormPadroes => ({
  validadeOrcamentoDias: String(p.validadeOrcamentoDias),
  reservaDiasAposAprovar: String(p.reservaDiasAposAprovar),
  multa: bpParaCampo(p.multaPercentualBp),
  juros: bpParaCampo(p.jurosMoraBp),
  caucao: bpParaCampo(p.caucaoPercentualBp),
  marcos: p.marcosAviso.join(', '),
  prefixoOrcamento: p.prefixoOrcamento,
  prefixoContrato: p.prefixoContrato,
});

/** Converte o formulário no que a API recebe; o que não dá para ler vira erro no campo certo. */
function paraEnvio(f: FormPadroes): { corpo: Record<string, unknown>; erros: Record<string, string> } {
  const erros: Record<string, string> = {};
  const percentual = (texto: string, campo: string) => {
    const bp = percentualParaBp(texto);
    if (bp === null) erros[campo] = 'Informe um percentual, por exemplo 50 ou 2,5.';
    return bp ?? 0;
  };
  const marcos = interpretarMarcos(f.marcos);
  if (marcos === null) erros.marcosAviso = 'Informe os dias separados por vírgula, de 0 a 365 (por exemplo: 30, 15, 7, 0).';
  return {
    erros,
    corpo: {
      validadeOrcamentoDias: Number(f.validadeOrcamentoDias),
      reservaDiasAposAprovar: Number(f.reservaDiasAposAprovar),
      multaPercentualBp: percentual(f.multa, 'multaPercentualBp'),
      jurosMoraBp: percentual(f.juros, 'jurosMoraBp'),
      caucaoPercentualBp: percentual(f.caucao, 'caucaoPercentualBp'),
      marcosAviso: marcos ?? [],
      prefixoOrcamento: f.prefixoOrcamento,
      prefixoContrato: f.prefixoContrato,
    },
  };
}

export function Padroes() {
  const { data, isPending, error } = useQuery({ queryKey: ['configuracoes'], queryFn: () => api<ConfiguracoesDto>('/configuracoes') });
  if (isPending) return <Carregando />;
  if (error) return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
  return <Formulario salvos={data.padroes} />;
}

function Formulario({ salvos }: { salvos: PadroesDto }) {
  const qc = useQueryClient();
  const [base, setBase] = useState(paraForm(salvos));
  const [f, setF] = useState(base);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const mudar = (parte: Partial<FormPadroes>) => setF((atual) => ({ ...atual, ...parte }));
  const alterado = JSON.stringify(f) !== JSON.stringify(base);
  const noPadrao = JSON.stringify(f) === JSON.stringify(paraForm(PADROES_DE_INSTALACAO));

  const salvar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => api<PadroesDto>('/configuracoes/padroes', { metodo: 'PUT', corpo }),
    onSuccess: (salvo) => {
      void qc.invalidateQueries({ queryKey: ['configuracoes'] });
      // Os formulários que usam estes padrões (novo orçamento e contrato) leem de novo na próxima abertura.
      void qc.invalidateQueries({ queryKey: ['orcamentos-padroes'] });
      void qc.invalidateQueries({ queryKey: ['contratos-padroes'] });
      const novo = paraForm(salvo);
      setBase(novo);
      setF(novo);
      setCampos({});
      setErro('');
      toast.success('Padrões salvos.');
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(Object.keys(e.campos).length === 0 ? e.message : 'Confira os campos destacados.');
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const { corpo, erros } = paraEnvio(f);
    const r = salvarPadroesSchema.safeParse(corpo);
    const problemas = { ...erros };
    if (!r.success) for (const i of r.error.issues) if (!problemas[i.path.join('.')]) problemas[i.path.join('.')] = i.message;
    if (Object.keys(problemas).length > 0) {
      setCampos(problemas);
      setErro('Confira os campos destacados.');
      return;
    }
    setCampos({});
    setErro('');
    salvar.mutate(corpo);
  }

  return (
    <form onSubmit={enviar} onKeyDown={(e) => teclasDoFormulario(e, !salvar.isPending && alterado)} noValidate className="space-y-5">
      <div className="grid max-w-5xl items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Orçamentos e reserva</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Campo id="validade" rotulo="Validade do orçamento" erro={campos.validadeOrcamentoDias} dica="Dias, contados da criação do orçamento.">
                <Input id="validade" type="number" min={1} max={365} inputMode="numeric" className="max-w-32 tabular-nums" value={f.validadeOrcamentoDias} onChange={(e) => mudar({ validadeOrcamentoDias: e.target.value })} aria-invalid={!!campos.validadeOrcamentoDias} />
              </Campo>
              <Campo id="reserva" rotulo="Reserva depois de aprovar" erro={campos.reservaDiasAposAprovar} dica="Dias corridos em que o orçamento aprovado segura o estoque. Sem contrato nesse prazo, o estoque é liberado.">
                <Input id="reserva" type="number" min={1} max={90} inputMode="numeric" className="max-w-32 tabular-nums" value={f.reservaDiasAposAprovar} onChange={(e) => mudar({ reservaDiasAposAprovar: e.target.value })} aria-invalid={!!campos.reservaDiasAposAprovar} />
              </Campo>
            </FieldGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contratos: valores sugeridos</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <p className="text-sm text-muted-foreground">Aparecem já preenchidos no passo "Condições" do contrato e podem ser ajustados em cada um. Use 0 para não sugerir.</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <PercentualCampo id="multa" rotulo="Multa por atraso" dica="do contrato" valor={f.multa} erro={campos.multaPercentualBp} aoMudar={(multa) => mudar({ multa })} />
                <PercentualCampo id="juros" rotulo="Juros de mora" dica="ao mês" valor={f.juros} erro={campos.jurosMoraBp} aoMudar={(juros) => mudar({ juros })} />
                <PercentualCampo id="caucao" rotulo="Caução" dica="do contrato" valor={f.caucao} erro={campos.caucaoPercentualBp} aoMudar={(caucao) => mudar({ caucao })} />
              </div>
            </FieldGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Avisos de vencimento</CardTitle>
          </CardHeader>
          <CardContent>
            <Campo id="marcos" rotulo="Avisar quando faltar (dias)" erro={campos.marcosAviso} dica="Dias antes do vencimento, separados por vírgula. Use 0 para avisar no dia. Cada marco gera um aviso por contrato.">
              <Input id="marcos" inputMode="numeric" autoComplete="off" className="font-mono tabular-nums" value={f.marcos} onChange={(e) => mudar({ marcos: e.target.value })} aria-invalid={!!campos.marcosAviso} />
            </Campo>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Numeração dos documentos</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo id="prefixo-orcamento" rotulo="Prefixo dos orçamentos" erro={campos.prefixoOrcamento} dica={`Ex.: ${f.prefixoOrcamento || 'ORC'}-2026-0001`}>
                  <Input id="prefixo-orcamento" maxLength={6} className="font-mono uppercase" value={f.prefixoOrcamento} onChange={(e) => mudar({ prefixoOrcamento: e.target.value.toUpperCase() })} aria-invalid={!!campos.prefixoOrcamento} />
                </Campo>
                <Campo id="prefixo-contrato" rotulo="Prefixo dos contratos" erro={campos.prefixoContrato} dica={`Ex.: ${f.prefixoContrato || 'CTR'}-2026-0001`}>
                  <Input id="prefixo-contrato" maxLength={6} className="font-mono uppercase" value={f.prefixoContrato} onChange={(e) => mudar({ prefixoContrato: e.target.value.toUpperCase() })} aria-invalid={!!campos.prefixoContrato} />
                </Campo>
              </div>
              <p className="text-xs text-muted-foreground">Os números já emitidos não mudam. Cada prefixo tem a sua contagem: trocar o prefixo recomeça em 0001.</p>
            </FieldGroup>
          </CardContent>
        </Card>
      </div>

      <BarraSalvar erro={erro} alterado={alterado}>
        <Button type="button" variant="outline" disabled={noPadrao} onClick={() => setF(paraForm(PADROES_DE_INSTALACAO))}>
          <RotateCcw />
          Restaurar o padrão
        </Button>
        <Button type="submit" disabled={salvar.isPending || !alterado}>
          {salvar.isPending && <Loader2 className="animate-spin" />}
          Salvar padrões
        </Button>
      </BarraSalvar>
    </form>
  );
}

function PercentualCampo({ id, rotulo, dica, valor, erro, aoMudar }: { id: string; rotulo: string; dica: string; valor: string; erro?: string; aoMudar(v: string): void }) {
  return (
    <Campo id={id} rotulo={rotulo} erro={erro}>
      <div className="relative">
        <Input id={id} inputMode="decimal" autoComplete="off" className="pr-8 tabular-nums" value={valor} onChange={(e) => aoMudar(e.target.value)} aria-invalid={!!erro} />
        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground">%</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{dica}</p>
    </Campo>
  );
}

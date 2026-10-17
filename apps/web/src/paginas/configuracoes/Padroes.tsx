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
import { Bell, CalendarClock, Hash, Loader2, Lock, Percent, RotateCcw, Shield, TrendingUp, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { GrupoDeAjustes, LinhaDeAjuste, UnidadeDoAjuste } from '@/componentes/Ajustes';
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
    <form onSubmit={enviar} onKeyDown={(e) => teclasDoFormulario(e, !salvar.isPending && alterado)} noValidate>
      <GrupoDeAjustes titulo="Orçamentos e reserva">
        <LinhaDeAjuste icone={CalendarClock} titulo="Validade do orçamento" htmlFor="validade" descricao="Contada da data em que o orçamento é criado" erro={campos.validadeOrcamentoDias}>
          <Input id="validade" type="number" min={1} max={365} inputMode="numeric" className="w-24 text-right tabular-nums" value={f.validadeOrcamentoDias} onChange={(e) => mudar({ validadeOrcamentoDias: e.target.value })} aria-invalid={!!campos.validadeOrcamentoDias} />
          <UnidadeDoAjuste>dias</UnidadeDoAjuste>
        </LinhaDeAjuste>
        <LinhaDeAjuste icone={Lock} titulo="Reserva depois de aprovar" htmlFor="reserva" descricao="Sem contrato nesse prazo, o estoque é liberado" erro={campos.reservaDiasAposAprovar}>
          <Input id="reserva" type="number" min={1} max={90} inputMode="numeric" className="w-24 text-right tabular-nums" value={f.reservaDiasAposAprovar} onChange={(e) => mudar({ reservaDiasAposAprovar: e.target.value })} aria-invalid={!!campos.reservaDiasAposAprovar} />
          <UnidadeDoAjuste>dias</UnidadeDoAjuste>
        </LinhaDeAjuste>
      </GrupoDeAjustes>

      <GrupoDeAjustes titulo="Contratos: valores sugeridos" descricao="Já vêm preenchidos ao criar um contrato e podem ser mudados em cada um.">
        <PercentualAjuste id="multa" icone={Percent} titulo="Multa por atraso" descricao="Percentual do valor do contrato" valor={f.multa} erro={campos.multaPercentualBp} aoMudar={(multa) => mudar({ multa })} />
        <PercentualAjuste id="juros" icone={TrendingUp} titulo="Juros de mora" descricao="Ao mês, depois do vencimento" valor={f.juros} erro={campos.jurosMoraBp} aoMudar={(juros) => mudar({ juros })} />
        <PercentualAjuste id="caucao" icone={Shield} titulo="Caução" descricao="Percentual do valor do contrato" valor={f.caucao} erro={campos.caucaoPercentualBp} aoMudar={(caucao) => mudar({ caucao })} />
      </GrupoDeAjustes>

      <GrupoDeAjustes titulo="Avisos de vencimento">
        <LinhaDeAjuste icone={Bell} titulo="Avisar quando faltar (dias)" htmlFor="marcos" descricao="Separados por vírgula. Use 0 para avisar no dia do vencimento." erro={campos.marcosAviso}>
          <Input id="marcos" inputMode="numeric" autoComplete="off" className="w-56 font-mono tabular-nums" value={f.marcos} onChange={(e) => mudar({ marcos: e.target.value })} aria-invalid={!!campos.marcosAviso} />
        </LinhaDeAjuste>
      </GrupoDeAjustes>

      <GrupoDeAjustes titulo="Numeração dos documentos">
        <LinhaDeAjuste icone={Hash} titulo="Prefixo dos orçamentos" htmlFor="prefixo-orcamento" descricao={`Exemplo: ${f.prefixoOrcamento || 'ORC'}-2026-0001`} erro={campos.prefixoOrcamento}>
          <Input id="prefixo-orcamento" maxLength={6} className="w-28 font-mono uppercase" value={f.prefixoOrcamento} onChange={(e) => mudar({ prefixoOrcamento: e.target.value.toUpperCase() })} aria-invalid={!!campos.prefixoOrcamento} />
        </LinhaDeAjuste>
        <LinhaDeAjuste icone={Hash} titulo="Prefixo dos contratos" htmlFor="prefixo-contrato" descricao={`Exemplo: ${f.prefixoContrato || 'CTR'}-2026-0001`} erro={campos.prefixoContrato}>
          <Input id="prefixo-contrato" maxLength={6} className="w-28 font-mono uppercase" value={f.prefixoContrato} onChange={(e) => mudar({ prefixoContrato: e.target.value.toUpperCase() })} aria-invalid={!!campos.prefixoContrato} />
        </LinhaDeAjuste>
      </GrupoDeAjustes>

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

function PercentualAjuste({ id, icone, titulo, descricao, valor, erro, aoMudar }: { id: string; icone: LucideIcon; titulo: string; descricao: string; valor: string; erro?: string; aoMudar(v: string): void }) {
  return (
    <LinhaDeAjuste icone={icone} titulo={titulo} htmlFor={id} descricao={descricao} erro={erro}>
      <Input id={id} inputMode="decimal" autoComplete="off" className="w-24 text-right tabular-nums" value={valor} onChange={(e) => aoMudar(e.target.value)} aria-invalid={!!erro} />
      <UnidadeDoAjuste>%</UnidadeDoAjuste>
    </LinhaDeAjuste>
  );
}

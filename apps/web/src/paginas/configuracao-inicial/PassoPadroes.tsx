import { bpParaCampo, percentualParaBp, salvarPadroesSchema, type PadroesDto } from '@locagest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Campo } from '@/componentes/Campo';
import { api, ApiError } from '@/lib/api';
import type { PreviaPadroes } from './Previa';

interface Props {
  padroes: PadroesDto;
  aoMudarPrevia(p: PreviaPadroes): void;
  aoContinuar(): void;
  aoPular(): void;
}

/** Terceiro passo: validade do orçamento, reserva e as condições sugeridas no contrato (multa, juros, caução). */
export function PassoPadroes({ padroes, aoMudarPrevia, aoContinuar, aoPular }: Props) {
  const qc = useQueryClient();
  const [validade, setValidade] = useState(String(padroes.validadeOrcamentoDias));
  const [reserva, setReserva] = useState(String(padroes.reservaDiasAposAprovar));
  const [multa, setMulta] = useState(bpParaCampo(padroes.multaPercentualBp));
  const [juros, setJuros] = useState(bpParaCampo(padroes.jurosMoraBp));
  const [caucao, setCaucao] = useState(bpParaCampo(padroes.caucaoPercentualBp));
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  useEffect(() => {
    aoMudarPrevia({ validade, reserva, multa, juros, caucao });
  }, [validade, reserva, multa, juros, caucao, aoMudarPrevia]);

  /** Converte os campos no que a API recebe; o que não dá para ler vira erro no campo certo. Marcos e prefixos seguem como estão. */
  function montar() {
    const erros: Record<string, string> = {};
    const percentual = (texto: string, campo: string) => {
      const bp = percentualParaBp(texto);
      if (bp === null) erros[campo] = 'Informe um percentual, por exemplo 50 ou 2,5.';
      return bp ?? 0;
    };
    const corpo = {
      validadeOrcamentoDias: Number(validade),
      reservaDiasAposAprovar: Number(reserva),
      multaPercentualBp: percentual(multa, 'multaPercentualBp'),
      jurosMoraBp: percentual(juros, 'jurosMoraBp'),
      caucaoPercentualBp: percentual(caucao, 'caucaoPercentualBp'),
      marcosAviso: padroes.marcosAviso,
      prefixoOrcamento: padroes.prefixoOrcamento,
      prefixoContrato: padroes.prefixoContrato,
    };
    return { corpo, erros };
  }

  const salvar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => api<PadroesDto>('/configuracoes/padroes', { metodo: 'PUT', corpo }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['configuracoes'] });
      void qc.invalidateQueries({ queryKey: ['orcamentos-padroes'] });
      void qc.invalidateQueries({ queryKey: ['contratos-padroes'] });
      aoContinuar();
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
    const { corpo, erros } = montar();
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

  const numero = (id: string, rotulo: string, valor: string, aoMudar: (v: string) => void, unidade: string, erroDoCampo?: string, dica?: string) => (
    <Campo id={id} rotulo={rotulo} erro={erroDoCampo} dica={dica}>
      <div className="flex items-center gap-2">
        <Input id={id} inputMode={unidade === '%' ? 'decimal' : 'numeric'} autoComplete="off" className="w-24 text-right tabular-nums" value={valor} onChange={(e) => aoMudar(e.target.value)} aria-invalid={!!erroDoCampo} />
        <span className="text-sm text-muted-foreground">{unidade}</span>
      </div>
    </Campo>
  );

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[1.75rem] leading-tight font-semibold">Como você trabalha</h1>
        <p className="text-sm text-muted-foreground">Valores que já vêm preenchidos ao criar orçamentos e contratos. Dá para mudar em cada documento.</p>
      </header>

      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          {numero('validade', 'Validade do orçamento', validade, setValidade, 'dias', campos.validadeOrcamentoDias)}
          {numero('reserva', 'Reserva depois de aprovar', reserva, setReserva, 'dias', campos.reservaDiasAposAprovar)}
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">Sem contrato dentro do prazo da reserva, o estoque é liberado.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {numero('multa', 'Multa por atraso', multa, setMulta, '%', campos.multaPercentualBp)}
          {numero('juros', 'Juros ao mês', juros, setJuros, '%', campos.jurosMoraBp)}
          {numero('caucao', 'Caução', caucao, setCaucao, '%', campos.caucaoPercentualBp)}
        </div>
        {erro && <FieldError role="alert">{erro}</FieldError>}
      </FieldGroup>

      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={aoPular}>
          Pular este passo
        </Button>
        <Button type="submit" disabled={salvar.isPending}>
          {salvar.isPending && <Loader2 className="animate-spin" />}
          Continuar
        </Button>
      </div>
    </form>
  );
}

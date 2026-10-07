import { formatarDataIso, somarDias, type ContratoDto } from '@locagest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Campo } from '@/componentes/Campo';
import { CampoDinheiro } from '@/componentes/CampoDinheiro';
import { SeletorData } from '@/componentes/SeletorData';
import { api, ApiError } from '@/lib/api';

interface Props {
  contrato: ContratoDto;
  aberto: boolean;
  aoFechar(): void;
}

/** Renovação: novo vencimento no mesmo contrato, com o valor adicional (se houver) e o histórico guardado. */
export function DialogoRenovar({ contrato: c, aberto, aoFechar }: Props) {
  const qc = useQueryClient();
  const [vencimento, setVencimento] = useState('');
  const [valor, setValor] = useState<number | null>(null);
  const [observacoes, setObservacoes] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});

  const renovar = useMutation({
    mutationFn: () =>
      api<ContratoDto>(`/contratos/${c.id}/renovar`, { metodo: 'POST', corpo: { vencimentoEm: vencimento, valorCentavos: valor ?? 0, observacoes } }),
    onSuccess: (r) => {
      qc.setQueryData(['contrato', String(r.id)], r);
      for (const chave of ['contratos', 'disponibilidade', 'produtos-disponiveis']) void qc.invalidateQueries({ queryKey: [chave] });
      toast.success(`Contrato renovado até ${formatarDataIso(r.vencimentoEm)}.`);
      aoFechar();
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setErros(e.campos);
        if (Object.keys(e.campos).length === 0) toast.error(e.message);
      } else toast.error('Não foi possível renovar. Tente novamente.');
    },
  });

  function confirmar() {
    if (!vencimento) return setErros({ vencimentoEm: 'Escolha a nova data de vencimento.' });
    setErros({});
    renovar.mutate();
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Renovar o contrato {c.numero}</DialogTitle>
          <DialogDescription>
            Hoje ele vence em {formatarDataIso(c.vencimentoEm)}. Os mesmos equipamentos precisam estar livres no período novo, e o histórico da renovação fica guardado.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Campo id="novo-vencimento" rotulo="Novo vencimento (dia da devolução)" erro={erros.vencimentoEm}>
            <SeletorData id="novo-vencimento" valor={vencimento} aoMudar={setVencimento} minimo={somarDias(c.vencimentoEm, 1)} invalido={!!erros.vencimentoEm} />
          </Campo>
          <Campo id="valor-renovacao" rotulo="Valor adicional (opcional)" erro={erros.valorCentavos} dica="Soma ao total do contrato. Deixe em branco se não houver cobrança extra.">
            <CampoDinheiro id="valor-renovacao" valor={valor} aoMudar={setValor} invalido={!!erros.valorCentavos} />
          </Campo>
          <Campo id="obs-renovacao" rotulo="Observação (opcional)" erro={erros.observacoes}>
            <Textarea id="obs-renovacao" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
          </Campo>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={renovar.isPending} onClick={confirmar}>
            {renovar.isPending && <Loader2 className="animate-spin" />}
            Renovar contrato
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { ROTULO_DESTINO_DEVOLUCAO, type ContratoDto, type DestinoDevolucao } from '@locagest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { api, ApiError } from '@/lib/api';

type Destino = DestinoDevolucao | 'ativo';
const OPCOES: OpcaoSeletor<Destino>[] = [
  { value: 'ativo', label: 'Voltou bem' },
  { value: 'manutencao', label: ROTULO_DESTINO_DEVOLUCAO.manutencao },
  { value: 'baixa', label: ROTULO_DESTINO_DEVOLUCAO.baixa },
];

interface Props {
  contrato: ContratoDto;
  aberto: boolean;
  aoFechar(): void;
}

/** Encerrar = equipamento devolvido. O que voltou com problema vai para manutenção ou baixa. */
export function DialogoEncerrar({ contrato: c, aberto, aoFechar }: Props) {
  const qc = useQueryClient();
  const [unidades, setUnidades] = useState<Record<number, Destino>>({});
  const [quantidades, setQuantidades] = useState<Record<number, { manutencao: number; baixa: number }>>({});

  const encerrar = useMutation({
    mutationFn: () =>
      api<ContratoDto>(`/contratos/${c.id}/encerrar`, {
        metodo: 'POST',
        corpo: {
          itens: c.itens
            .map((i) => ({
              itemId: i.id,
              unidades: i.unidades
                .filter((u) => (unidades[u.id] ?? 'ativo') !== 'ativo')
                .map((u) => ({ unidadeId: u.id, destino: unidades[u.id] as DestinoDevolucao })),
              manutencao: quantidades[i.id]?.manutencao ?? 0,
              baixa: quantidades[i.id]?.baixa ?? 0,
            }))
            .filter((i) => i.unidades.length > 0 || i.manutencao > 0 || i.baixa > 0),
        },
      }),
    onSuccess: (r) => {
      qc.setQueryData(['contrato', String(r.id)], r);
      for (const chave of ['contratos', 'historico-cliente', 'disponibilidade', 'produtos-disponiveis', 'produtos', 'produto']) {
        void qc.invalidateQueries({ queryKey: [chave] });
      }
      toast.success(`Contrato ${r.numero} encerrado. O estoque foi liberado.`);
      aoFechar();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Não foi possível encerrar. Tente novamente.'),
  });

  const problemas =
    Object.values(unidades).filter((d) => d !== 'ativo').length + Object.values(quantidades).reduce((soma, q) => soma + q.manutencao + q.baixa, 0);

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Encerrar o contrato {c.numero}</DialogTitle>
          <DialogDescription>
            Marque o que voltou com problema: vai para manutenção ou baixa e sai do estoque disponível. O resto volta ao estoque como estava.
          </DialogDescription>
        </DialogHeader>

        <ul className="max-h-[50vh] space-y-4 overflow-y-auto pr-1">
          {c.itens.map((i) => (
            <li key={i.id} className="rounded-md border px-3 py-2.5">
              <p className="text-sm font-medium">
                {i.quantidade} × {i.produtoNome}
              </p>
              {i.controle === 'unidade' ? (
                <ul className="mt-2 space-y-1.5">
                  {i.unidades.map((u) => (
                    <li key={u.id} className="flex items-center justify-between gap-3 text-sm">
                      <span>
                        <span className="font-mono">{u.codigo}</span>
                        {u.patrimonio && <span className="text-muted-foreground"> · {u.patrimonio}</span>}
                      </span>
                      <div className="w-40">
                        <Seletor valor={unidades[u.id] ?? 'ativo'} opcoes={OPCOES} aoMudar={(d) => setUnidades((atual) => ({ ...atual, [u.id]: d }))} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {(['manutencao', 'baixa'] as const).map((tipo) => (
                    <label key={tipo} className="text-sm">
                      <span className="mb-1 block text-xs text-muted-foreground">{ROTULO_DESTINO_DEVOLUCAO[tipo]} (de {i.quantidade})</span>
                      <Input
                        type="number"
                        min={0}
                        max={i.quantidade}
                        inputMode="numeric"
                        className="tabular-nums"
                        value={quantidades[i.id]?.[tipo] ?? 0}
                        onChange={(e) =>
                          setQuantidades((atual) => ({
                            ...atual,
                            [i.id]: { manutencao: 0, baixa: 0, ...atual[i.id], [tipo]: Math.max(0, Math.min(i.quantidade, Number(e.target.value) || 0)) },
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>

        <DialogFooter>
          <span className="mr-auto self-center text-sm text-muted-foreground">{problemas === 0 ? 'Tudo volta ao estoque.' : `${problemas} com problema.`}</span>
          <Button type="button" variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={encerrar.isPending} onClick={() => encerrar.mutate()}>
            {encerrar.isPending && <Loader2 className="animate-spin" />}
            Encerrar contrato
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

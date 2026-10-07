import { formatarReais, PERIODOS, ROTULO_PERIODO, totalDoItem, valorPorUnidade, type Periodo } from '@locagest/shared';
import { Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { CampoDinheiro } from '@/componentes/CampoDinheiro';
import { composicaoAutomatica, periodosParaEnvio, type ItemForm } from '@/lib/orcamento';
import { cn } from '@/lib/utils';

interface Props {
  item: ItemForm;
  inicio: string;
  fim: string;
  /** Mensagens de erro por campo, já recortadas para este item (quantidade, descontoCentavos, periodos...). */
  erros: Record<string, string>;
  aoMudar(mudancas: Partial<ItemForm>): void;
  aoRemover(): void;
  /** Conteúdo extra logo abaixo da quantidade (no contrato, a escolha das unidades). */
  extra?: ReactNode;
}

const UNIDADE: Record<Periodo, [string, string]> = { mensal: ['mês', 'meses'], semanal: ['semana', 'semanas'], diaria: ['dia', 'dias'] };

/** Um produto no orçamento: quantidade, composição do período (automática ou manual), preços e desconto. */
export function CartaoItem({ item, inicio, fim, erros, aoMudar, aoRemover, extra }: Props) {
  const periodos = periodosParaEnvio(item.composicao);
  const desconto = item.descontoCentavos ?? 0;
  const total = totalDoItem({ quantidade: item.quantidade, descontoCentavos: Number.isFinite(desconto) ? desconto : 0, periodos });
  const porUnidade = valorPorUnidade(periodos);
  const semPreco = PERIODOS.filter((p) => item.composicao[p].quantidade > 0 && !item.composicao[p].valor);
  const acimaDoEstoque = item.quantidade > item.disponivel;

  function mudarPeriodo(p: Periodo, mudanca: Partial<{ quantidade: number; valor: number | null }>) {
    aoMudar({ composicao: { ...item.composicao, [p]: { ...item.composicao[p], ...mudanca } } });
  }

  function alternarAutomatico(automatico: boolean) {
    if (!automatico) return aoMudar({ automatico });
    const q = composicaoAutomatica(inicio, fim);
    aoMudar({
      automatico,
      composicao: Object.fromEntries(
        PERIODOS.map((p) => [p, { ...item.composicao[p], quantidade: q[p] }]),
      ) as ItemForm['composicao'],
    });
  }

  return (
    <article className="rounded-lg border bg-card" aria-label={`Item ${item.nome}`}>
      <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div>
          <h3 className="font-medium">{item.nome}</h3>
          <p className="text-xs text-muted-foreground">
            <span className="font-mono">{item.prefixo}</span> · {item.disponivel} livre{item.disponivel === 1 ? '' : 's'} no período
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remover ${item.nome}`} title="Remover" onClick={aoRemover}>
          <Trash2 />
        </Button>
      </header>

      <div className="grid gap-4 px-4 py-4">
        <div className="w-32">
          <Label htmlFor={`qtd-${item.chave}`} className="mb-1.5 text-sm">
            Quantidade
          </Label>
          <Input
            id={`qtd-${item.chave}`}
            type="number"
            min={1}
            max={item.disponivel}
            inputMode="numeric"
            className="tabular-nums"
            value={Number.isNaN(item.quantidade) ? '' : item.quantidade}
            onChange={(e) => aoMudar({ quantidade: e.target.value === '' ? Number.NaN : Number(e.target.value) })}
            aria-invalid={!!erros.quantidade || acimaDoEstoque}
          />
          {(erros.quantidade || acimaDoEstoque) && (
            <p role="alert" className="mt-1 text-xs text-destructive">
              {erros.quantidade ?? `Só ${item.disponivel} livre${item.disponivel === 1 ? '' : 's'} neste período.`}
            </p>
          )}
        </div>

        {extra}

        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Período cobrado, por unidade</p>
            <div className="flex items-center gap-2">
              <Label htmlFor={`auto-${item.chave}`} className="text-xs font-normal text-muted-foreground">
                Calcular pelo calendário
              </Label>
              <Switch id={`auto-${item.chave}`} checked={item.automatico} onCheckedChange={alternarAutomatico} />
            </div>
          </div>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-1.5 text-left font-medium">Período</th>
                  <th className="px-3 py-1.5 text-left font-medium">Quantidade</th>
                  <th className="px-3 py-1.5 text-left font-medium">Valor de cada</th>
                  <th className="px-3 py-1.5 text-right font-medium">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {PERIODOS.map((p) => {
                  const c = item.composicao[p];
                  const subtotal = c.quantidade * (c.valor && Number.isFinite(c.valor) ? c.valor : 0);
                  return (
                    <tr key={p} className={cn(c.quantidade === 0 && 'text-muted-foreground')}>
                      <td className="px-3 py-2 whitespace-nowrap">{ROTULO_PERIODO[p]}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {item.automatico ? (
                          <span className="tabular-nums">
                            {c.quantidade} {UNIDADE[p][c.quantidade === 1 ? 0 : 1]}
                          </span>
                        ) : (
                          <Input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            aria-label={`Quantidade de períodos ${ROTULO_PERIODO[p].toLowerCase()}`}
                            className="h-8 w-20 tabular-nums"
                            value={c.quantidade}
                            onChange={(e) => mudarPeriodo(p, { quantidade: Math.max(0, Number(e.target.value) || 0) })}
                          />
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="w-32">
                          <CampoDinheiro
                            id={`valor-${item.chave}-${p}`}
                            valor={c.valor}
                            aoMudar={(v) => mudarPeriodo(p, { valor: v })}
                            invalido={!!erros[`periodos.${p}`]}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{subtotal > 0 ? formatarReais(subtotal) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {item.automatico && <p className="mt-1.5 text-xs text-muted-foreground">Os valores de cada período seguem a tabela do produto, mas podem ser ajustados aqui só para este documento.</p>}
          {semPreco.length > 0 && (
            <p role="alert" className="mt-1.5 text-xs text-warning">
              Falta o valor {semPreco.length === 1 ? 'do período' : 'dos períodos'}: {semPreco.map((p) => ROTULO_PERIODO[p].toLowerCase()).join(', ')}.
            </p>
          )}
          {erros.periodos && <p role="alert" className="mt-1.5 text-xs text-destructive">{erros.periodos}</p>}
        </div>
      </div>

      <footer className="flex flex-wrap items-end justify-between gap-3 border-t bg-muted/30 px-4 py-3">
        <div>
          <Label htmlFor={`desc-${item.chave}`} className="mb-1.5 text-xs font-normal text-muted-foreground">
            Desconto neste item (opcional)
          </Label>
          <div className="w-36">
            <CampoDinheiro id={`desc-${item.chave}`} valor={item.descontoCentavos} aoMudar={(v) => aoMudar({ descontoCentavos: v })} invalido={!!erros.descontoCentavos} />
          </div>
          {erros.descontoCentavos && <p role="alert" className="mt-1 text-xs text-destructive">{erros.descontoCentavos}</p>}
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">
            {formatarReais(porUnidade)} por unidade × {Number.isNaN(item.quantidade) ? 0 : item.quantidade}
          </p>
          <p className="text-lg font-semibold tabular-nums">{formatarReais(total)}</p>
        </div>
      </footer>
    </article>
  );
}

import type { ModeloContratoResumoDto, Pagina } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { FileSignature, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Carregando } from '@/componentes/Carregando';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

interface Props {
  modeloId: number | null;
  aoEscolher(id: number): void;
  aoVoltar(): void;
  aoContinuar(): void;
}

/** Passo 2: o modelo de texto do contrato (o texto fica gravado no contrato quando o PDF é gerado). */
export function PassoModelo({ modeloId, aoEscolher, aoVoltar, aoContinuar }: Props) {
  const { data, isPending, error } = useQuery({
    queryKey: ['modelos-contrato', 'ativos-para-contrato'],
    queryFn: () => api<Pagina<ModeloContratoResumoDto>>('/modelos-contrato?situacao=ativos&porPagina=100'),
  });

  return (
    <div className="max-w-3xl">
      <h2 className="text-lg font-semibold tracking-tight">Qual modelo de contrato usar?</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        O texto do modelo fica gravado neste contrato quando o PDF é gerado: editar o modelo depois não muda contratos já gerados.
      </p>

      <div className="mt-4">
        {isPending ? (
          <Carregando />
        ) : error ? (
          <p role="alert" className="text-sm text-destructive">
            {error.message}
          </p>
        ) : data.total === 0 ? (
          <div className="rounded-lg border border-dashed bg-card px-6 py-10 text-center">
            <FileSignature className="mx-auto mb-3 size-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">Nenhum modelo ativo</p>
            <p className="mt-1 text-sm text-muted-foreground">Ative ou crie um modelo em "Modelos de contrato".</p>
            <Button className="mt-4" variant="outline" render={<Link to="/modelos-contrato" />} nativeButton={false}>
              Abrir modelos de contrato
            </Button>
          </div>
        ) : (
          <div role="radiogroup" aria-label="Modelo do contrato" className="space-y-2">
            {data.itens.map((m) => {
              const selecionado = m.id === modeloId;
              const comAvisos = m.avisos > 0;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={selecionado}
                  disabled={comAvisos}
                  onClick={() => aoEscolher(m.id)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-lg border bg-card px-4 py-3 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                    selecionado ? 'border-primary bg-accent/50 ring-1 ring-primary' : 'hover:bg-muted/50',
                    comAvisos && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <span className={cn('mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border', selecionado ? 'border-primary' : 'border-input')} aria-hidden>
                    {selecionado && <span className="size-2 rounded-full bg-primary" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{m.nome}</span>
                      {m.padrao && <Badge variant="outline">Padrão</Badge>}
                      <span className="text-xs text-muted-foreground">versão {m.versao}</span>
                    </span>
                    {comAvisos && (
                      <span className="mt-1 flex items-center gap-1.5 text-xs text-warning">
                        <TriangleAlert className="size-3.5" aria-hidden />
                        O texto tem {m.avisos} aviso{m.avisos === 1 ? '' : 's'}: corrija em "Modelos de contrato" antes de usar.
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <BarraSalvar className="mt-6">
        <Button type="button" variant="outline" onClick={aoVoltar}>
          Voltar
        </Button>
        <Button type="button" disabled={modeloId === null} onClick={aoContinuar}>
          Continuar
        </Button>
      </BarraSalvar>
    </div>
  );
}

import { Download, Loader2, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAtualizacao } from '@/lib/atualizacao';

/** Faixa no topo do sistema quando há versão nova (só no aplicativo desktop). */
export function AvisoAtualizacao() {
  const atualizacao = useAtualizacao();
  const [dispensada, setDispensada] = useState<string | null>(null);
  const estado = atualizacao?.estado;
  if (!atualizacao || !estado) return null;
  const { estado: situacao, versaoNova, progresso } = estado;
  if (situacao !== 'disponivel' && situacao !== 'baixando' && situacao !== 'pronta') return null;
  if (situacao === 'disponivel' && dispensada === versaoNova) return null;

  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
      <p className="flex items-center gap-2">
        <Download className="size-4 shrink-0 text-primary" aria-hidden />
        {situacao === 'disponivel' && (
          <span>
            Nova versão do LocaGest disponível: <span className="font-medium tabular-nums">{versaoNova}</span>.{' '}
            <Link to="/configuracoes/atualizacao" className="underline-offset-2 hover:underline">
              Ver novidades
            </Link>
          </span>
        )}
        {situacao === 'baixando' && (
          <span>
            Baixando a versão <span className="font-medium tabular-nums">{versaoNova}</span>... <span className="tabular-nums">{progresso}%</span>
          </span>
        )}
        {situacao === 'pronta' && (
          <span>
            A versão <span className="font-medium tabular-nums">{versaoNova}</span> está pronta. O sistema fecha e abre de novo sozinho; seus dados são mantidos.
          </span>
        )}
      </p>
      <div className="flex gap-2">
        {situacao === 'disponivel' && (
          <>
            <Button variant="ghost" size="sm" onClick={() => setDispensada(versaoNova)}>
              <X />
              Depois
            </Button>
            <Button size="sm" onClick={() => void atualizacao.baixar()}>
              <Download />
              Baixar atualização
            </Button>
          </>
        )}
        {situacao === 'baixando' && (
          <Button size="sm" disabled>
            <Loader2 className="animate-spin" />
            Baixando
          </Button>
        )}
        {situacao === 'pronta' && (
          <Button size="sm" onClick={() => void atualizacao.instalar()}>
            <RefreshCw />
            Reiniciar e atualizar
          </Button>
        )}
      </div>
    </div>
  );
}

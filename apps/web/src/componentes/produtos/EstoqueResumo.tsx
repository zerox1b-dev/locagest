import type { EstoqueResumo as Estoque } from '@locagest/shared';

/** "5 de 8" com o detalhe de manutenção e baixa embaixo, quando houver. */
export function EstoqueTexto({ estoque }: { estoque: Estoque }) {
  const detalhes = [
    estoque.manutencao > 0 && `${estoque.manutencao} em manutenção`,
    estoque.baixa > 0 && `${estoque.baixa} em baixa`,
  ].filter(Boolean);

  return (
    <div className="leading-tight">
      <span className="font-medium tabular-nums">
        {estoque.ativas} <span className="font-normal text-muted-foreground">de {estoque.total}</span>
      </span>
      {detalhes.length > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{detalhes.join(' · ')}</p>}
    </div>
  );
}

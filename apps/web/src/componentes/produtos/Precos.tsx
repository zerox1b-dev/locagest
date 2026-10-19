import { formatarReais, NOME_PERIODO, PERIODOS, type Precos as PrecosDto } from '@locagest/shared';

/** Preços definidos, um por linha ("R$ 150,00/dia"). */
export function PrecosTexto({ precos }: { precos: PrecosDto }) {
  const definidos = PERIODOS.filter((p) => precos[p] !== null);
  if (definidos.length === 0) return <span className="text-muted-foreground">Sem preço</span>;
  return (
    <span className="flex flex-col text-xs leading-snug tabular-nums">
      {definidos.map((p) => (
        <span key={p}>
          {formatarReais(precos[p]!)}
          <span className="text-muted-foreground">/{NOME_PERIODO[p][0]}</span>
        </span>
      ))}
    </span>
  );
}

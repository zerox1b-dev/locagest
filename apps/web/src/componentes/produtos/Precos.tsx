import { formatarReais, PERIODOS, type Precos as PrecosDto } from '@locagest/shared';

const SUFIXO = { diaria: 'dia', semanal: 'semana', mensal: 'mês' } as const;

/** Preços definidos, em uma linha ("R$ 150,00/dia · R$ 2.500,00/mês"). */
export function PrecosTexto({ precos }: { precos: PrecosDto }) {
  const definidos = PERIODOS.filter((p) => precos[p] !== null);
  if (definidos.length === 0) return <span className="text-muted-foreground">Sem preço</span>;
  return (
    <span className="tabular-nums">
      {definidos.map((p) => `${formatarReais(precos[p]!)}/${SUFIXO[p]}`).join(' · ')}
    </span>
  );
}

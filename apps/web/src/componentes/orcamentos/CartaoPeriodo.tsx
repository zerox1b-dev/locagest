import { comporPeriodo } from '@locagest/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Campo } from '@/componentes/Campo';
import { SeletorPeriodo } from '@/componentes/SeletorData';

interface Props {
  inicio: string;
  fim: string;
  aoMudar(inicio: string, fim: string): void;
  minimo: string;
  erro?: string;
}

const plural = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

/** Período de locação escolhido no calendário, com a divisão em meses, quinzenas, semanas e dias. */
export function CartaoPeriodo({ inicio, fim, aoMudar, minimo, erro }: Props) {
  const composicao = inicio !== '' && fim !== '' ? comporPeriodo(inicio, fim) : null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Período de locação</CardTitle>
      </CardHeader>
      <CardContent>
        <Campo id="periodo" rotulo="De tal dia até tal dia" erro={erro}>
          <SeletorPeriodo id="periodo" inicio={inicio} fim={fim} aoMudar={aoMudar} minimo={minimo} invalido={!!erro} />
        </Campo>
        {composicao && (
          <p className="mt-2 text-xs text-muted-foreground">
            {plural(composicao.totalDias, 'dia', 'dias')}
            {' = '}
            {[
              composicao.meses > 0 && plural(composicao.meses, 'mês', 'meses'),
              composicao.quinzenas > 0 && plural(composicao.quinzenas, 'quinzena', 'quinzenas'),
              composicao.semanas > 0 && plural(composicao.semanas, 'semana', 'semanas'),
              composicao.dias > 0 && plural(composicao.dias, 'dia', 'dias'),
            ]
              .filter(Boolean)
              .join(' + ')}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

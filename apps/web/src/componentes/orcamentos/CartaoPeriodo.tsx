import { comporPeriodo, HORAS_DO_DIA, HORAS_FIM_MEIA_DIARIA } from '@locagest/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Campo } from '@/componentes/Campo';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { SeletorPeriodo } from '@/componentes/SeletorData';

interface Props {
  inicio: string;
  fim: string;
  aoMudar(inicio: string, fim: string): void;
  minimo: string;
  erro?: string;
  /** Meia diária (só quando início e fim são o mesmo dia): período dentro das 24 horas. */
  meia: MeiaDiaria | null;
  aoMudarMeia(meia: MeiaDiaria | null): void;
  erroMeia?: string;
}

export interface MeiaDiaria {
  de: string;
  ate: string;
}

const OPCOES_DE: OpcaoSeletor<string>[] = HORAS_DO_DIA.slice(0, 23).map((h) => ({ value: h, label: h }));
const OPCOES_ATE: OpcaoSeletor<string>[] = HORAS_FIM_MEIA_DIARIA.map((h) => ({ value: h, label: h }));
const MEIA_PADRAO: MeiaDiaria = { de: '08:00', ate: '14:00' };

const plural = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

/** Período de locação escolhido no calendário, com a divisão em meses, quinzenas, semanas e dias. */
export function CartaoPeriodo({ inicio, fim, aoMudar, minimo, erro, meia, aoMudarMeia, erroMeia }: Props) {
  const umDia = inicio !== '' && inicio === fim;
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
        {umDia && (
          <div className="mt-3 space-y-2 rounded-md border bg-muted/30 p-3">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="meia-diaria" className="font-normal">
                Meia diária (escolher o período dentro das 24 horas)
              </Label>
              <Switch id="meia-diaria" checked={meia !== null} onCheckedChange={(ligada) => aoMudarMeia(ligada ? MEIA_PADRAO : null)} />
            </div>
            {meia && (
              <div className="grid max-w-md grid-cols-2 gap-3">
                <Campo id="meia-de" rotulo="Das" erro={erroMeia}>
                  <Seletor id="meia-de" valor={meia.de} opcoes={OPCOES_DE} aoMudar={(de) => aoMudarMeia({ ...meia, de })} invalido={!!erroMeia} />
                </Campo>
                <Campo id="meia-ate" rotulo="Às">
                  <Seletor id="meia-ate" valor={meia.ate} opcoes={OPCOES_ATE} aoMudar={(ate) => aoMudarMeia({ ...meia, ate })} invalido={!!erroMeia} />
                </Campo>
              </div>
            )}
          </div>
        )}
        {composicao && !(umDia && meia) && (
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
        {umDia && meia && <p className="mt-2 text-xs text-muted-foreground">1 meia diária, das {meia.de} às {meia.ate}</p>}
      </CardContent>
    </Card>
  );
}

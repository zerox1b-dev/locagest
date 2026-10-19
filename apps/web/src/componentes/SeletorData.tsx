import { formatarDataIso } from '@locagest/shared';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { ptBR } from 'react-day-picker/locale';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { deIso, paraIso } from '@/lib/datas';
import { cn } from '@/lib/utils';

const estiloGatilho = 'w-full justify-start font-normal tabular-nums';

interface PropsData {
  id?: string;
  valor: string;
  aoMudar(iso: string): void;
  /** Datas antes desta ("AAAA-MM-DD") ficam bloqueadas. */
  minimo?: string;
  invalido?: boolean;
}

/** Escolha de uma data pelo calendário. */
export function SeletorData({ id, valor, aoMudar, minimo, invalido }: PropsData) {
  const [aberto, setAberto] = useState(false);
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger
        render={
          <Button id={id} type="button" variant="outline" className={cn(estiloGatilho, !valor && 'text-muted-foreground')} aria-invalid={invalido} />
        }
      >
        <CalendarDays aria-hidden />
        {valor ? formatarDataIso(valor) : 'Escolher data'}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={ptBR}
          selected={valor ? deIso(valor) : undefined}
          defaultMonth={valor ? deIso(valor) : undefined}
          disabled={minimo ? { before: deIso(minimo) } : undefined}
          onSelect={(d) => {
            if (!d) return;
            aoMudar(paraIso(d));
            setAberto(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

interface PropsPeriodo {
  id?: string;
  inicio: string;
  fim: string;
  aoMudar(inicio: string, fim: string): void;
  minimo?: string;
  invalido?: boolean;
}

/** Período "de tal dia até tal dia": clica na data inicial e depois na final. */
export function SeletorPeriodo({ id, inicio, fim, aoMudar, minimo, invalido }: PropsPeriodo) {
  const [aberto, setAberto] = useState(false);
  const [parcial, setParcial] = useState<DateRange | undefined>(undefined);
  const selecionado = parcial ?? (inicio && fim ? { from: deIso(inicio), to: deIso(fim) } : undefined);

  return (
    <Popover
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (!o) setParcial(undefined);
      }}
    >
      <PopoverTrigger
        render={
          <Button id={id} type="button" variant="outline" className={cn(estiloGatilho, !inicio && 'text-muted-foreground')} aria-invalid={invalido} />
        }
      >
        <CalendarDays aria-hidden />
        {inicio && fim ? `${formatarDataIso(inicio)}  até  ${formatarDataIso(fim)}` : 'Escolher o período'}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="range"
          locale={ptBR}
          numberOfMonths={2}
          selected={selecionado}
          defaultMonth={inicio ? deIso(inicio) : undefined}
          disabled={minimo ? { before: deIso(minimo) } : undefined}
          // A escolha é controlada aqui: o segundo clique no mesmo dia vale locação de 1 dia só.
          onSelect={() => {}}
          onDayClick={(dia) => {
            if (!parcial?.from || parcial.to) {
              setParcial({ from: dia, to: undefined });
              return;
            }
            const [de, ate] = dia < parcial.from ? [dia, parcial.from] : [parcial.from, dia];
            aoMudar(paraIso(de), paraIso(ate));
            setAberto(false);
            setParcial(undefined);
          }}
        />
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          {parcial?.from ? 'Agora escolha o dia da devolução. Clique de novo no mesmo dia para alugar por 1 dia.' : 'Escolha o dia da retirada e depois o da devolução.'}
        </p>
      </PopoverContent>
    </Popover>
  );
}

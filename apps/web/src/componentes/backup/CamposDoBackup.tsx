import {
  DIAS_DA_SEMANA,
  FREQUENCIAS_BACKUP,
  ROTULO_FREQUENCIA_BACKUP,
  salvarAgendamentoBackupSchema,
  textoDoAgendamento,
  type AgendamentoBackup,
  type EstadoAgendamentoBackup,
  type FrequenciaBackup,
} from '@locagest/shared';
import { FolderOpen, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Campo } from '@/componentes/Campo';
import { ponteDesktop } from '@/lib/desktop';
import { cn } from '@/lib/utils';

/** Como a tela edita a agenda do backup: texto nos campos numéricos. */
export interface FormBackup {
  pasta: string;
  frequencia: FrequenciaBackup;
  hora: string;
  diasSemana: number[];
  diaMes: string;
  manter: string;
}

export const paraFormBackup = (e: AgendamentoBackup): FormBackup => ({
  pasta: e.pasta ?? '',
  frequencia: e.frequencia,
  hora: e.hora,
  diasSemana: e.diasSemana,
  diaMes: String(e.diaMes),
  manter: String(e.manter),
});

/** Confere o formulário e devolve o corpo da API, ou os erros por campo. */
export function paraEnvioBackup(f: FormBackup): { corpo: Record<string, unknown>; erros: Record<string, string> } {
  const corpo = {
    pasta: f.pasta.trim() || null,
    frequencia: f.frequencia,
    hora: f.hora,
    diasSemana: f.diasSemana,
    diaMes: Number(f.diaMes),
    manter: Number(f.manter),
  };
  const r = salvarAgendamentoBackupSchema.safeParse(corpo);
  const erros: Record<string, string> = {};
  if (!r.success) for (const i of r.error.issues) erros[String(i.path[0])] ??= i.message;
  return { corpo, erros };
}

/** Agenda como o servidor entende, para escrever "Todos os dias às 22:00" enquanto a pessoa ainda edita. */
export function agendaDoForm(f: FormBackup): AgendamentoBackup {
  const dia = Number(f.diaMes);
  const manter = Number(f.manter);
  return {
    pasta: f.pasta.trim() || null,
    frequencia: f.frequencia,
    hora: /^([01]\d|2[0-3]):[0-5]\d$/.test(f.hora) ? f.hora : '22:00',
    diasSemana: f.diasSemana,
    diaMes: Number.isInteger(dia) && dia >= 1 && dia <= 31 ? dia : 1,
    manter: Number.isInteger(manter) && manter >= 1 ? manter : 10,
  };
}

export const textoDaAgendaDoForm = (f: FormBackup) => textoDoAgendamento(agendaDoForm(f));

interface Props {
  valor: FormBackup;
  aoMudar(parte: Partial<FormBackup>): void;
  erros: Record<string, string>;
  /** Mostra o que foi gravado por último (usado em Configurações). */
  estado?: EstadoAgendamentoBackup;
}

/**
 * Pasta, frequência, hora e quantas cópias guardar. No aplicativo desktop a pasta vem de uma janela do Windows;
 * no navegador (servidor) digita-se o caminho da pasta no computador onde o sistema roda.
 */
export function CamposDoBackup({ valor, aoMudar, erros }: Props) {
  const ponte = ponteDesktop();

  async function escolher() {
    const pasta = await ponte?.backup.escolherPasta();
    if (pasta) aoMudar({ pasta });
  }

  const alternarDia = (d: number) =>
    aoMudar({ diasSemana: valor.diasSemana.includes(d) ? valor.diasSemana.filter((x) => x !== d) : [...valor.diasSemana, d].sort((a, b) => a - b) });

  return (
    <div className="flex flex-col gap-5">
      <Campo id="backup-pasta" rotulo="Pasta do backup" erro={erros.pasta} dica="De preferência em outro disco ou numa pasta sincronizada com a nuvem.">
        {ponte ? (
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={cn('min-h-8 min-w-0 flex-1 truncate rounded-md border px-3 py-1.5 font-mono text-sm', valor.pasta ? '' : 'text-muted-foreground')}
              title={valor.pasta || undefined}
            >
              {valor.pasta || 'Nenhuma pasta escolhida'}
            </div>
            <Button type="button" variant="outline" onClick={() => void escolher()}>
              <FolderOpen data-icon="inline-start" />
              {valor.pasta ? 'Trocar' : 'Escolher pasta'}
            </Button>
            {valor.pasta && (
              <Button type="button" variant="ghost" size="icon" aria-label="Remover a pasta (desliga o backup automático)" onClick={() => aoMudar({ pasta: '' })}>
                <X />
              </Button>
            )}
          </div>
        ) : (
          <Input id="backup-pasta" placeholder="Ex.: D:\Backups\LocaGest" value={valor.pasta} onChange={(e) => aoMudar({ pasta: e.target.value })} aria-invalid={!!erros.pasta} />
        )}
      </Campo>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Com que frequência</p>
        <div role="radiogroup" aria-label="Frequência do backup" className="grid grid-cols-3 gap-2">
          {FREQUENCIAS_BACKUP.map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={valor.frequencia === f}
              onClick={() => aoMudar({ frequencia: f })}
              className={cn(
                'rounded-lg border bg-card px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                valor.frequencia === f ? 'border-primary ring-1 ring-primary' : 'hover:bg-muted/50',
              )}
            >
              {ROTULO_FREQUENCIA_BACKUP[f]}
            </button>
          ))}
        </div>
      </div>

      {valor.frequencia === 'semanal' && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Em quais dias</p>
          <div role="group" aria-label="Dias da semana" className="flex flex-wrap gap-1.5">
            {DIAS_DA_SEMANA.map((nome, d) => (
              <button
                key={nome}
                type="button"
                aria-pressed={valor.diasSemana.includes(d)}
                title={nome}
                onClick={() => alternarDia(d)}
                className={cn(
                  'h-8 min-w-11 rounded-md border px-2 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                  valor.diasSemana.includes(d) ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted/50',
                )}
              >
                {nome.slice(0, 3).replace(/^./, (c) => c.toUpperCase())}
              </button>
            ))}
          </div>
          {erros.diasSemana && <p className="text-sm text-destructive">{erros.diasSemana}</p>}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="backup-hora" rotulo="Horário" erro={erros.hora} dica="Hora do computador onde o sistema está.">
          <Input id="backup-hora" type="time" className="w-32 tabular-nums" value={valor.hora} onChange={(e) => aoMudar({ hora: e.target.value })} aria-invalid={!!erros.hora} />
        </Campo>
        {valor.frequencia === 'mensal' && (
          <Campo id="backup-dia" rotulo="Dia do mês" erro={erros.diaMes} dica="Em meses mais curtos, vale o último dia.">
            <Input id="backup-dia" type="number" min={1} max={31} inputMode="numeric" className="w-24 text-right tabular-nums" value={valor.diaMes} onChange={(e) => aoMudar({ diaMes: e.target.value })} aria-invalid={!!erros.diaMes} />
          </Campo>
        )}
        <Campo id="backup-manter" rotulo="Cópias guardadas" erro={erros.manter} dica="As mais antigas são apagadas.">
          <Input id="backup-manter" type="number" min={1} max={100} inputMode="numeric" className="w-24 text-right tabular-nums" value={valor.manter} onChange={(e) => aoMudar({ manter: e.target.value })} aria-invalid={!!erros.manter} />
        </Campo>
      </div>
    </div>
  );
}

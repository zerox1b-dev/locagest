import type { EstadoAgendamentoBackup } from '@locagest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { CamposDoBackup, paraEnvioBackup, paraFormBackup, textoDaAgendaDoForm, type FormBackup } from '@/componentes/backup/CamposDoBackup';
import { api, ApiError } from '@/lib/api';
import type { PreviaBackup } from './Previa';

interface Props {
  estado: EstadoAgendamentoBackup;
  aoMudarPrevia(p: PreviaBackup): void;
  aoContinuar(): void;
  /** Nenhuma pasta escolhida: equivale a pular (o pai pede a confirmação). */
  aoPular(): void;
}

/** Primeiro passo (só no aplicativo desktop): onde guardar o backup automático do banco, a que horas e com que frequência. */
export function PassoBackup({ estado, aoMudarPrevia, aoContinuar, aoPular }: Props) {
  const qc = useQueryClient();
  const [f, setF] = useState<FormBackup>(() => paraFormBackup(estado));
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const mudar = (parte: Partial<FormBackup>) => setF((atual) => ({ ...atual, ...parte }));

  useEffect(() => {
    aoMudarPrevia({ pasta: f.pasta, agenda: textoDaAgendaDoForm(f), manter: Number(f.manter) || 0 });
  }, [f, aoMudarPrevia]);

  const salvar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => api<EstadoAgendamentoBackup>('/backup/agendamento', { metodo: 'PUT', corpo }),
    onSuccess: (novo) => {
      qc.setQueryData(['backup-agendamento'], novo);
      aoContinuar();
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(Object.keys(e.campos).length === 0 ? e.message : '');
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!f.pasta.trim()) return aoPular();
    const { corpo, erros } = paraEnvioBackup(f);
    if (Object.keys(erros).length > 0) {
      setCampos(erros);
      setErro('');
      return;
    }
    setCampos({});
    setErro('');
    salvar.mutate(corpo);
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[1.75rem] leading-tight font-semibold">Proteja os seus dados</h1>
        <p className="text-sm text-muted-foreground">
          O sistema guarda cópias do banco de dados (clientes, orçamentos e contratos) na pasta que você escolher, sozinho, no horário que definir.
        </p>
      </header>

      <CamposDoBackup valor={f} aoMudar={mudar} erros={campos} />
      {erro && <FieldError role="alert">{erro}</FieldError>}

      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={aoPular}>
          Pular este passo
        </Button>
        <Button type="submit" disabled={salvar.isPending}>
          {salvar.isPending && <Loader2 className="animate-spin" />}
          Continuar
        </Button>
      </div>
    </form>
  );
}

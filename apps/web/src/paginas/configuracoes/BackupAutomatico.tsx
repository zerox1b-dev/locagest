import type { EstadoAgendamentoBackup } from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, DatabaseBackup, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError } from '@/components/ui/field';
import { CamposDoBackup, paraEnvioBackup, paraFormBackup, textoDaAgendaDoForm, type FormBackup } from '@/componentes/backup/CamposDoBackup';
import { Carregando } from '@/componentes/Carregando';
import { api, ApiError } from '@/lib/api';
import { formatarDataHora } from '@/lib/formatar';

/** Configurações > Dados e backup: backup automático em pasta, com a agenda, a situação do último e "fazer agora". */
export function BackupAutomatico() {
  const { data, isPending, error } = useQuery({ queryKey: ['backup-agendamento'], queryFn: () => api<EstadoAgendamentoBackup>('/backup/agendamento') });
  if (isPending) return <Carregando />;
  if (error) return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
  return <Formulario salvo={data} />;
}

const igual = (a: FormBackup, b: FormBackup) => JSON.stringify(a) === JSON.stringify(b);

function Formulario({ salvo }: { salvo: EstadoAgendamentoBackup }) {
  const qc = useQueryClient();
  const [base, setBase] = useState<FormBackup>(() => paraFormBackup(salvo));
  const [f, setF] = useState<FormBackup>(base);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const alterado = !igual(f, base);

  const mudar = (parte: Partial<FormBackup>) => setF((atual) => ({ ...atual, ...parte }));

  const guardar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => api<EstadoAgendamentoBackup>('/backup/agendamento', { metodo: 'PUT', corpo }),
    onSuccess: (novo) => {
      qc.setQueryData(['backup-agendamento'], novo);
      const form = paraFormBackup(novo);
      setBase(form);
      setF(form);
      setCampos({});
      setErro('');
      toast.success(novo.ativo ? 'Backup automático salvo.' : 'Backup automático desligado.');
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(Object.keys(e.campos).length === 0 ? e.message : 'Confira os campos destacados.');
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  const agora = useMutation({
    mutationFn: () => api<EstadoAgendamentoBackup>('/backup/agendamento/executar', { metodo: 'POST' }),
    onSuccess: (novo) => {
      qc.setQueryData(['backup-agendamento'], novo);
      toast.success('Backup gravado na pasta.');
    },
    onError: (e) => {
      void qc.invalidateQueries({ queryKey: ['backup-agendamento'] });
      toast.error(e instanceof ApiError ? e.message : 'Não foi possível fazer o backup.');
    },
  });

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const { corpo, erros } = paraEnvioBackup(f);
    if (Object.keys(erros).length > 0) {
      setCampos(erros);
      setErro('Confira os campos destacados.');
      return;
    }
    setCampos({});
    setErro('');
    guardar.mutate(corpo);
  }

  return (
    <section className="mb-7">
      <div className="mb-2 px-0.5">
        <h3 className="text-sm font-semibold">Backup automático</h3>
        <p className="text-xs text-muted-foreground">O sistema grava uma cópia do banco e dos arquivos na pasta escolhida, no horário definido.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <DatabaseBackup className="size-4 text-muted-foreground" aria-hidden />
            {salvo.ativo ? 'Ligado' : 'Desligado'}
          </CardTitle>
          {salvo.ativo && <CardDescription>{textoDaAgendaDoForm(paraFormBackup(salvo))}</CardDescription>}
        </CardHeader>
        <CardContent>
          <form onSubmit={enviar} noValidate className="flex flex-col gap-5">
            <CamposDoBackup valor={f} aoMudar={mudar} erros={campos} />
            {erro && <FieldError role="alert">{erro}</FieldError>}

            {salvo.ativo && (
              <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
                <dt className="text-muted-foreground">Último backup</dt>
                <dd>{salvo.ultimoEm ? `${formatarDataHora(salvo.ultimoEm)}${salvo.ultimoArquivo ? ` (${salvo.ultimoArquivo})` : ''}` : 'Ainda não rodou'}</dd>
                <dt className="text-muted-foreground">Próximo</dt>
                <dd>{salvo.proximoEm ? formatarDataHora(salvo.proximoEm) : '—'}</dd>
              </dl>
            )}
            {salvo.ultimoResultado === 'erro' && (
              <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>O último backup automático falhou: {salvo.ultimoErro}. O sistema tenta de novo em 30 minutos.</span>
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={!salvo.ativo || alterado || agora.isPending}
                title={alterado ? 'Salve as alterações antes' : undefined}
                onClick={() => agora.mutate()}
              >
                {agora.isPending ? <Loader2 className="animate-spin" /> : <DatabaseBackup />}
                Fazer backup agora
              </Button>
              <Button type="submit" disabled={guardar.isPending || !alterado}>
                {guardar.isPending && <Loader2 className="animate-spin" />}
                Salvar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}

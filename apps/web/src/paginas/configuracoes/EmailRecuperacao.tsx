import { trocarEmailSchema, type CodigoEnviadoDto, type EmailRecuperacaoDto } from '@locagest/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Mail, MailCheck, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GrupoDeAjustes, LinhaDeAjuste } from '@/componentes/Ajustes';
import { Carregando } from '@/componentes/Carregando';
import { api, ApiError } from '@/lib/api';

/**
 * E-mail para onde vai o código de "Esqueci a senha". Está vinculado à licença; para trocar, o código de
 * confirmação é enviado ao endereço NOVO, e a troca só vale depois de digitá-lo aqui.
 */
export function EmailRecuperacao() {
  const qc = useQueryClient();
  const disponivel = useQuery({ queryKey: ['recuperacao-disponivel'], queryFn: () => api<{ disponivel: boolean }>('/auth/recuperacao') });
  const atual = useQuery({ queryKey: ['email-recuperacao'], queryFn: () => api<EmailRecuperacaoDto>('/configuracoes/email') });
  const [novoEmail, setNovoEmail] = useState('');
  const [enviado, setEnviado] = useState<CodigoEnviadoDto | null>(null);
  const [codigo, setCodigo] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (disponivel.isPending || atual.isPending) return <Carregando />;
  const podeTrocar = disponivel.data?.disponivel === true;

  function mostrarErro(err: unknown, padrao: string) {
    if (err instanceof ApiError) {
      setCampos(err.campos);
      if (Object.keys(err.campos).length === 0) setErro(err.message);
    } else setErro(padrao);
  }

  async function pedirCodigo(e: FormEvent) {
    e.preventDefault();
    setErro('');
    const r = trocarEmailSchema.safeParse({ email: novoEmail });
    if (!r.success) return setCampos({ email: r.error.issues[0]?.message ?? 'Informe um e-mail válido.' });
    setCampos({});
    setEnviando(true);
    try {
      setEnviado(await api<CodigoEnviadoDto>('/configuracoes/email/solicitar', { corpo: r.data }));
      setCodigo('');
    } catch (err) {
      mostrarErro(err, 'Não foi possível enviar o código. Tente novamente.');
    } finally {
      setEnviando(false);
    }
  }

  async function confirmar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    if (!/^\d{6}$/.test(codigo)) return setCampos({ codigo: 'Informe o código de 6 dígitos enviado por e-mail.' });
    setCampos({});
    setEnviando(true);
    try {
      const r = await api<EmailRecuperacaoDto>('/configuracoes/email/confirmar', { corpo: { codigo } });
      qc.setQueryData(['email-recuperacao'], r);
      toast.success('E-mail de recuperação atualizado.');
      setEnviado(null);
      setNovoEmail('');
      setCodigo('');
    } catch (err) {
      mostrarErro(err, 'Não foi possível confirmar o código.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div>
      <GrupoDeAjustes titulo="E-mail de recuperação" descricao="Se você esquecer a senha do administrador, o código de recuperação é enviado para este e-mail.">
        <LinhaDeAjuste icone={Mail} titulo="E-mail atual" descricao={atual.data?.email ?? 'Nenhum e-mail cadastrado'} />
        {!podeTrocar ? (
          <LinhaDeAjuste icone={Send} titulo="Trocar o e-mail" descricao="A troca do e-mail só está disponível no aplicativo instalado e ativado." />
        ) : !enviado ? (
          <form onSubmit={pedirCodigo} noValidate>
            <LinhaDeAjuste icone={Send} titulo="Trocar o e-mail" htmlFor="novoEmail" descricao="Enviaremos um código de confirmação para o endereço novo antes de trocar." erro={campos.email ?? (erro || undefined)}>
              <Input id="novoEmail" type="email" autoComplete="email" className="w-72" placeholder="novo@empresa.com.br" value={novoEmail} onChange={(e) => setNovoEmail(e.target.value)} aria-invalid={!!campos.email} />
              <Button type="submit" disabled={enviando}>
                {enviando && <Loader2 className="animate-spin" />}
                Enviar código
              </Button>
            </LinhaDeAjuste>
          </form>
        ) : (
          <form onSubmit={confirmar} noValidate>
            <LinhaDeAjuste
              icone={MailCheck}
              titulo="Digite o código recebido"
              htmlFor="codigo"
              descricao={
                <>
                  Enviamos um código para <strong>{enviado.email}</strong>. Ele vale por {enviado.validadeMinutos} minutos.
                </>
              }
              erro={campos.codigo ?? (erro || undefined)}
            >
              <Input
                id="codigo"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                className="w-32 text-center font-mono tracking-widest"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
                aria-invalid={!!campos.codigo}
              />
              <Button type="submit" disabled={enviando}>
                {enviando && <Loader2 className="animate-spin" />}
                Confirmar troca
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={enviando}
                onClick={() => {
                  setEnviado(null);
                  setErro('');
                  setCampos({});
                }}
              >
                Cancelar
              </Button>
            </LinhaDeAjuste>
          </form>
        )}
      </GrupoDeAjustes>
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Copy, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError } from '@/components/ui/field';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { ponteDesktop } from '@/lib/desktop';
import { formatarDataHora } from '@/lib/formatar';

/** `ABCD-EFGH-JKMN` escondida como `ABCD-••••-••••`: só o começo, para reconhecer a chave sem expô-la. */
function esconder(chave: string): string {
  const [inicio = '', ...resto] = chave.split('-');
  return [inicio, ...resto.map((p) => '•'.repeat(p.length))].join('-');
}

/** Licença deste computador (só no aplicativo instalado): ver a chave usada na ativação e liberar a vaga. */
export function Licenca() {
  const ponte = ponteDesktop();
  const info = useQuery({ queryKey: ['licenca-info'], queryFn: () => ponte!.licenca.info(), enabled: ponte !== undefined });
  const [visivel, setVisivel] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  if (!ponte) {
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="text-lg">Licença</CardTitle>
          <CardDescription>A licença é gerenciada no aplicativo instalado do LocaGest.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  if (info.isPending) return <Carregando />;
  const dados = info.data;

  async function copiar(chave: string) {
    try {
      await navigator.clipboard.writeText(chave);
      toast.success('Chave copiada.');
    } catch {
      toast.error('Não foi possível copiar. Selecione e copie manualmente.');
    }
  }

  async function desativar() {
    setErro('');
    setEnviando(true);
    try {
      const r = await ponte!.licenca.desativar();
      if ('erro' in r) {
        setErro(r.erro);
        setConfirmando(false);
      } else {
        toast.success('Vaga liberada. O LocaGest vai reiniciar e pedir a chave de licença.');
      }
    } catch {
      setErro('Não foi possível liberar a vaga. Tente novamente.');
      setConfirmando(false);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <KeyRound className="size-5 text-muted-foreground" aria-hidden />
            Licença deste computador
          </CardTitle>
          <CardDescription>Dados da ativação do LocaGest neste computador.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!dados?.ativado ? (
            <p className="text-sm text-muted-foreground">Este computador não está ativado.</p>
          ) : (
            <>
              <div>
                <p className="text-sm text-muted-foreground">Computador</p>
                <p className="font-medium">{dados.nomeComputador}</p>
              </div>
              {dados.ativadoEm && (
                <div>
                  <p className="text-sm text-muted-foreground">Ativado em</p>
                  <p className="font-medium">{formatarDataHora(dados.ativadoEm)}</p>
                </div>
              )}
              <div>
                <p className="text-sm text-muted-foreground">Chave de licença</p>
                {dados.chave ? (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <code className="rounded-md bg-muted px-2.5 py-1 font-mono text-sm tracking-wider">{visivel ? dados.chave : esconder(dados.chave)}</code>
                    <Button type="button" variant="ghost" size="icon" onClick={() => setVisivel((v) => !v)} aria-label={visivel ? 'Esconder a chave' : 'Mostrar a chave'} title={visivel ? 'Esconder' : 'Mostrar'}>
                      {visivel ? <EyeOff /> : <Eye />}
                    </Button>
                    <Button type="button" variant="ghost" size="icon" onClick={() => void copiar(dados.chave!)} aria-label="Copiar a chave" title="Copiar">
                      <Copy />
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    A chave não foi guardada neste computador (ativado por uma versão anterior). Ela continua válida: use a que você recebeu ao comprar.
                  </p>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {dados?.ativado && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Desativar este computador</CardTitle>
            <CardDescription>
              Libera a vaga desta chave para ativar o LocaGest em outro computador. O sistema reinicia e passa a pedir a chave de novo; os dados
              cadastrados continuam salvos neste computador.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {erro && <FieldError role="alert">{erro}</FieldError>}
            <Button variant="destructive" onClick={() => setConfirmando(true)}>
              Desativar este computador
            </Button>
          </CardContent>
        </Card>
      )}

      <Confirmar
        aberto={confirmando}
        titulo="Desativar este computador?"
        descricao="A vaga da chave será liberada e o LocaGest vai reiniciar pedindo a chave de licença. Para voltar a usar neste computador, será preciso ativar de novo."
        rotuloConfirmar={enviando ? 'Desativando...' : 'Desativar'}
        enviando={enviando}
        aoConfirmar={() => void desativar()}
        aoFechar={() => !enviando && setConfirmando(false)}
      />
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, Copy, Eye, EyeOff, KeyRound, Monitor, Power } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { GrupoDeAjustes, LinhaDeAjuste } from '@/componentes/Ajustes';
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
      <GrupoDeAjustes>
        <LinhaDeAjuste icone={KeyRound} titulo="A licença é gerenciada no aplicativo instalado do LocaGest." />
      </GrupoDeAjustes>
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
    <div>
      <GrupoDeAjustes titulo="Este computador">
        {!dados?.ativado ? (
          <LinhaDeAjuste icone={KeyRound} titulo="Este computador não está ativado" />
        ) : (
          <>
            <LinhaDeAjuste icone={Monitor} titulo="Computador" descricao={dados.nomeComputador} />
            {dados.ativadoEm && <LinhaDeAjuste icone={CalendarCheck} titulo="Ativado em" descricao={formatarDataHora(dados.ativadoEm)} />}
            <LinhaDeAjuste
              icone={KeyRound}
              titulo="Chave de licença"
              descricao={dados.chave ? undefined : 'A chave não foi guardada neste computador (ativado por uma versão anterior). Ela continua válida: use a que você recebeu ao comprar.'}
            >
              {dados.chave && (
                <>
                  <code className="rounded-md bg-muted px-2.5 py-1 font-mono text-sm tracking-wider">{visivel ? dados.chave : esconder(dados.chave)}</code>
                  <Button type="button" variant="ghost" size="icon" onClick={() => setVisivel((v) => !v)} aria-label={visivel ? 'Esconder a chave' : 'Mostrar a chave'} title={visivel ? 'Esconder' : 'Mostrar'}>
                    {visivel ? <EyeOff /> : <Eye />}
                  </Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => void copiar(dados.chave!)} aria-label="Copiar a chave" title="Copiar">
                    <Copy />
                  </Button>
                </>
              )}
            </LinhaDeAjuste>
          </>
        )}
      </GrupoDeAjustes>

      {dados?.ativado && (
        <GrupoDeAjustes titulo="Mudar de computador">
          <LinhaDeAjuste
            icone={Power}
            titulo="Desativar este computador"
            descricao="Libera a vaga desta chave para ativar o LocaGest em outro computador. O sistema reinicia e pede a chave de novo; os dados cadastrados continuam salvos neste computador."
            erro={erro}
          >
            <Button variant="destructive" onClick={() => setConfirmando(true)}>
              Desativar
            </Button>
          </LinhaDeAjuste>
        </GrupoDeAjustes>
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

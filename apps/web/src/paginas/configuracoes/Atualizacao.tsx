import { CircleCheck, Download, FlaskConical, Info, Loader2, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { GrupoDeAjustes, LinhaDeAjuste } from '@/componentes/Ajustes';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { useAtualizacao } from '@/lib/atualizacao';
import { ponteDesktop } from '@/lib/desktop';
import { formatarDataHora } from '@/lib/formatar';

/** Participar do beta: este computador passa a receber as versões de teste antes do lançamento. */
function ParticiparDoBeta({ aoMudar }: { aoMudar: () => void }) {
  const ponte = ponteDesktop()?.atualizacao;
  const [participa, setParticipa] = useState<boolean | null>(null);
  const [instaladoBeta, setInstaladoBeta] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    void ponte?.beta().then((b) => {
      if (!b) return;
      setParticipa(b.participa);
      setInstaladoBeta(b.instaladoBeta);
    });
  }, [ponte]);

  if (!ponte || participa === null) return null;

  async function alternar(valor: boolean) {
    setSalvando(true);
    try {
      const r = await ponte!.definirBeta(valor);
      if (r) {
        setParticipa(r.participa);
        toast.success(r.participa ? 'Você agora recebe as versões beta.' : 'Você voltou a receber só as versões finais.');
        aoMudar();
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <GrupoDeAjustes titulo="Versões de teste">
      <LinhaDeAjuste
        icone={FlaskConical}
        titulo="Participar do beta"
        htmlFor="participar-beta"
        descricao={
          instaladoBeta && !participa
            ? 'A versão instalada é beta. Sem participar, você só recebe uma atualização quando sair uma versão final mais nova que esta.'
            : 'Receba as versões de teste antes do lançamento final. Elas trazem novidades primeiro, mas podem ter falhas. Seus dados e configurações são mantidos.'
        }
      >
        <Switch id="participar-beta" checked={participa} disabled={salvando} onCheckedChange={(v) => void alternar(v)} aria-label="Receber versões beta neste computador" />
      </LinhaDeAjuste>
    </GrupoDeAjustes>
  );
}

/** Atualização do LocaGest (só no aplicativo instalado): ver a versão, procurar versão nova e atualizar. */
export function Atualizacao() {
  const atualizacao = useAtualizacao();
  const [verificando, setVerificando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  if (!atualizacao) {
    return (
      <GrupoDeAjustes>
        <LinhaDeAjuste icone={Download} titulo="As atualizações são feitas pelo aplicativo instalado do LocaGest." />
      </GrupoDeAjustes>
    );
  }
  const { estado } = atualizacao;
  if (!estado) return <Carregando />;

  async function verificar() {
    setVerificando(true);
    try {
      await atualizacao!.verificar();
    } finally {
      setVerificando(false);
    }
  }

  const ocupado = verificando || estado.estado === 'verificando';
  const situacao =
    estado.estado === 'indisponivel'
      ? 'A atualização automática só funciona no aplicativo instalado.'
      : estado.estado === 'verificando'
        ? 'Procurando versão nova...'
        : estado.estado === 'atualizado'
          ? 'Você está com a versão mais recente.'
          : estado.versaoNova
            ? `Versão nova disponível: ${estado.versaoNova}`
            : undefined;

  return (
    <div>
      <GrupoDeAjustes titulo="Versão" descricao="O sistema procura versões novas sozinho. Você escolhe quando baixar e instalar; os cadastros e as configurações são mantidos.">
        <LinhaDeAjuste
          icone={estado.estado === 'atualizado' ? CircleCheck : estado.estado === 'verificando' ? Loader2 : Info}
          titulo={`Versão instalada: ${estado.versaoAtual}`}
          descricao={
            <>
              {situacao}
              {estado.verificadoEm && <span className="block">Última verificação: {formatarDataHora(estado.verificadoEm)}</span>}
            </>
          }
        >
          {(estado.estado === 'disponivel' || (estado.estado === 'erro' && estado.versaoNova)) && (
            <Button onClick={() => void atualizacao.baixar()}>
              <Download />
              Baixar atualização
            </Button>
          )}
          {estado.estado === 'baixando' && (
            <Button disabled>
              <Loader2 className="animate-spin" />
              Baixando
            </Button>
          )}
          {estado.estado === 'pronta' && (
            <Button onClick={() => setConfirmando(true)}>
              <RefreshCw />
              Reiniciar e atualizar
            </Button>
          )}
          {estado.estado !== 'indisponivel' && estado.estado !== 'baixando' && estado.estado !== 'pronta' && (
            <Button variant="outline" disabled={ocupado} onClick={() => void verificar()}>
              {ocupado ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Procurar atualização
            </Button>
          )}
        </LinhaDeAjuste>

        {estado.estado === 'erro' && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-danger-soft px-4 py-3 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            {estado.erro}
          </div>
        )}

        {estado.versaoNova && estado.estado !== 'atualizado' && (
          <div className="rounded-xl border bg-card px-4 py-3">
            <p className="text-sm font-semibold">Novidades da versão {estado.versaoNova}</p>
            {estado.novidades ? <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{estado.novidades}</p> : <p className="mt-1 text-sm text-muted-foreground">Sem notas para esta versão.</p>}
            {estado.estado === 'baixando' && (
              <div className="mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={estado.progresso} aria-label="Progresso do download">
                <div className="h-1 overflow-hidden rounded-full bg-border">
                  <div className="h-full bg-primary transition-[width]" style={{ width: `${estado.progresso}%` }} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">{estado.progresso}%</p>
              </div>
            )}
          </div>
        )}
      </GrupoDeAjustes>

      <ParticiparDoBeta aoMudar={() => void verificar()} />

      <Confirmar
        aberto={confirmando}
        titulo="Reiniciar e atualizar agora?"
        descricao="O LocaGest vai fechar, instalar a versão nova e abrir de novo sozinho. Salve o que estiver fazendo antes de continuar."
        rotuloConfirmar="Reiniciar e atualizar"
        tom="normal"
        aoConfirmar={() => {
          setConfirmando(false);
          void atualizacao.instalar();
        }}
        aoFechar={() => setConfirmando(false)}
      />
    </div>
  );
}

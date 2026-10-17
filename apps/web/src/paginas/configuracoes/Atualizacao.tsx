import { CircleCheck, Download, FlaskConical, Loader2, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <FlaskConical className="size-5 text-muted-foreground" aria-hidden />
          Participar do beta
        </CardTitle>
        <CardDescription>
          Receba as versões de teste antes do lançamento final. Elas trazem novidades primeiro, mas podem ter falhas. Seus dados e configurações são mantidos.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="flex items-center justify-between gap-4 text-sm font-medium">
          Receber versões beta neste computador
          <Switch checked={participa} disabled={salvando} onCheckedChange={(v) => void alternar(v)} aria-label="Receber versões beta neste computador" />
        </label>
        {instaladoBeta && !participa && (
          <p className="text-sm text-muted-foreground">
            A versão instalada é beta. Sem participar, você só recebe uma atualização quando sair a versão final que seja mais nova que esta.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Atualização do LocaGest (só no aplicativo instalado): ver a versão, procurar versão nova e atualizar. */
export function Atualizacao() {
  const atualizacao = useAtualizacao();
  const [verificando, setVerificando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  if (!atualizacao) {
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="text-lg">Atualização</CardTitle>
          <CardDescription>As atualizações são feitas pelo aplicativo instalado do LocaGest.</CardDescription>
        </CardHeader>
      </Card>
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

  return (
    <div className="max-w-xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Download className="size-5 text-muted-foreground" aria-hidden />
            Atualização do LocaGest
          </CardTitle>
          <CardDescription>
            O sistema procura versões novas sozinho. Você escolhe quando baixar e instalar; os cadastros e as configurações são mantidos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-sm text-muted-foreground">Versão instalada</p>
            <p className="font-medium tabular-nums">{estado.versaoAtual}</p>
          </div>

          {estado.estado === 'indisponivel' && (
            <p className="text-sm text-muted-foreground">A atualização automática só funciona no aplicativo instalado.</p>
          )}

          {(estado.estado === 'atualizado' || estado.estado === 'verificando') && (
            <p className="flex items-center gap-1.5 text-sm text-success">
              {estado.estado === 'verificando' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CircleCheck className="size-4" aria-hidden />}
              {estado.estado === 'verificando' ? 'Procurando versão nova...' : 'Você está com a versão mais recente.'}
            </p>
          )}

          {estado.estado === 'erro' && (
            <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {estado.erro}
            </p>
          )}

          {estado.versaoNova && estado.estado !== 'atualizado' && (
            <div className="rounded-md border bg-muted/40 p-3">
              <p className="text-sm text-muted-foreground">Versão nova</p>
              <p className="font-medium tabular-nums">{estado.versaoNova}</p>
              {estado.novidades && (
                <>
                  <p className="mt-3 text-sm text-muted-foreground">Novidades</p>
                  <p className="text-sm whitespace-pre-line">{estado.novidades}</p>
                </>
              )}
              {estado.estado === 'baixando' && (
                <div className="mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={estado.progresso} aria-label="Progresso do download">
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary transition-[width]" style={{ width: `${estado.progresso}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">{estado.progresso}%</p>
                </div>
              )}
            </div>
          )}

          {estado.verificadoEm && <p className="text-xs text-muted-foreground">Última verificação: {formatarDataHora(estado.verificadoEm)}</p>}

          <div className="flex flex-wrap gap-2">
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
          </div>
        </CardContent>
      </Card>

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

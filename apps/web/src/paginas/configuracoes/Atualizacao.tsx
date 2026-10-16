import { CircleCheck, Download, Loader2, RefreshCw, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { useAtualizacao } from '@/lib/atualizacao';
import { formatarDataHora } from '@/lib/formatar';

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

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DatabaseBackup, Download, FolderOpen, HardDrive, Loader2, RotateCcw, TriangleAlert, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Confirmar } from '@/componentes/Confirmar';
import { api } from '@/lib/api';
import { ponteDesktop, type InfoPastaDados, type InspecaoDaPasta } from '@/lib/desktop';
import { formatarDataHora } from '@/lib/formatar';

interface EstadoDoBackup {
  restauracaoPendente: boolean;
  preparadaEm: string | null;
  backupFeitoEm: string | null;
  backupDaVersao: string | null;
}

const useEstadoDoBackup = () => useQuery({ queryKey: ['backup', 'estado'], queryFn: () => api<EstadoDoBackup>('/backup/estado') });

/** Envia o arquivo como corpo da requisição, acompanhando o progresso (o `fetch` não informa o envio). */
function enviarArquivo(arquivo: File, aoProgredir: (percentual: number) => void): Promise<EstadoDoBackup> {
  return new Promise((resolver, rejeitar) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/backup/restaurar');
    xhr.setRequestHeader('content-type', 'application/zip');
    xhr.upload.onprogress = (e) => e.lengthComputable && aoProgredir(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => rejeitar(new Error('Não foi possível falar com o servidor. Confira a rede e tente de novo.'));
    xhr.onload = () => {
      let corpo: unknown = null;
      try {
        corpo = JSON.parse(xhr.responseText);
      } catch {
        // resposta sem JSON
      }
      if (xhr.status >= 200 && xhr.status < 300) resolver(corpo as EstadoDoBackup);
      else rejeitar(new Error((corpo as { erro?: string } | null)?.erro ?? 'Não foi possível enviar o backup.'));
    };
    xhr.send(arquivo);
  });
}

function CartaoDoBackup() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <DatabaseBackup className="size-5 text-muted-foreground" aria-hidden />
          Fazer backup
        </CardTitle>
        <CardDescription>
          Baixa um arquivo com todos os cadastros, orçamentos, contratos e os PDFs e fotos guardados. Guarde em um lugar seguro, fora deste computador (pen drive, disco externo ou nuvem da empresa).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button render={<a href="/api/backup" download />} nativeButton={false} onClick={() => toast.info('O backup está sendo gerado. O download começa em instantes.')}>
          <Download data-icon="inline-start" />
          Baixar backup
        </Button>
        <p className="text-xs text-muted-foreground">O arquivo contém dados pessoais dos clientes (CPF, CNPJ, endereços). Não envie por e-mail nem deixe em pasta compartilhada.</p>
      </CardContent>
    </Card>
  );
}

function CartaoDeRestauracao() {
  const cliente = useQueryClient();
  const estado = useEstadoDoBackup();
  const entrada = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [erro, setErro] = useState('');
  const ponte = ponteDesktop();
  const pendente = estado.data?.restauracaoPendente === true;

  async function enviar() {
    if (!arquivo) return;
    setErro('');
    setEnviando(true);
    setProgresso(0);
    try {
      await enviarArquivo(arquivo, setProgresso);
      await cliente.invalidateQueries({ queryKey: ['backup', 'estado'] });
      toast.success('Backup conferido. Reinicie o sistema para concluir a restauração.');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível enviar o backup.');
    } finally {
      setEnviando(false);
      setArquivo(null);
      if (entrada.current) entrada.current.value = '';
    }
  }

  async function cancelar() {
    try {
      await api('/backup/restauracao', { metodo: 'DELETE' });
      await cliente.invalidateQueries({ queryKey: ['backup', 'estado'] });
      toast.success('Restauração cancelada.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível cancelar.');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Upload className="size-5 text-muted-foreground" aria-hidden />
          Restaurar um backup
        </CardTitle>
        <CardDescription>
          Substitui todos os dados do sistema pelos do arquivo de backup. Os dados de agora ficam guardados numa pasta chamada "anteriores", dentro da pasta dos dados.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {pendente ? (
          <div role="status" className="space-y-3 rounded-lg border bg-muted/40 p-4">
            <p className="flex items-start gap-2 text-sm font-medium">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              Restauração pronta. Ela só vale depois de reiniciar o sistema.
            </p>
            <p className="text-sm text-muted-foreground">
              Backup feito em {estado.data?.backupFeitoEm ? formatarDataHora(estado.data.backupFeitoEm) : 'data desconhecida'}
              {estado.data?.backupDaVersao ? ` (versão ${estado.data.backupDaVersao})` : ''}. Até lá, o sistema continua com os dados de agora.
            </p>
            <div className="flex flex-wrap gap-2">
              {ponte ? (
                <Button onClick={() => void ponte.aplicativo.reiniciar()}>
                  <RotateCcw data-icon="inline-start" />
                  Reiniciar e restaurar agora
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">Reinicie o servidor do LocaGest para concluir.</p>
              )}
              <Button variant="outline" onClick={() => void cancelar()}>
                Cancelar restauração
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <input
              ref={entrada}
              id="arquivo-backup"
              type="file"
              accept=".zip,application/zip"
              className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium"
              onChange={(e) => {
                setErro('');
                setArquivo(e.target.files?.[0] ?? null);
              }}
              disabled={enviando}
              aria-label="Arquivo de backup (.zip)"
            />
            {enviando && (
              <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progresso} aria-label="Envio do backup">
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-primary transition-[width]" style={{ width: `${progresso}%` }} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">{progresso < 100 ? `Enviando ${progresso}%` : 'Conferindo o arquivo...'}</p>
              </div>
            )}
            {erro && (
              <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {erro}
              </p>
            )}
          </div>
        )}
      </CardContent>

      <Confirmar
        aberto={arquivo !== null && !enviando && !pendente}
        titulo="Restaurar este backup?"
        descricao={`O arquivo "${arquivo?.name ?? ''}" será conferido e, ao reiniciar o sistema, vai substituir TODOS os dados atuais (cadastros, orçamentos, contratos, PDFs e fotos). Os dados de agora ficam guardados na pasta "anteriores". Todos precisarão entrar de novo.`}
        rotuloConfirmar="Enviar e conferir"
        aoConfirmar={() => void enviar()}
        aoFechar={() => {
          setArquivo(null);
          if (entrada.current) entrada.current.value = '';
        }}
      />
    </Card>
  );
}

/** Local dos dados (só no aplicativo instalado): ver onde o banco está e mudar para outra pasta. */
function CartaoDaPasta() {
  const ponte = ponteDesktop();
  const info = useQuery({ queryKey: ['dados-info'], queryFn: () => ponte!.dados.info(), enabled: ponte !== undefined });
  const [escolhida, setEscolhida] = useState<InspecaoDaPasta | null>(null);
  const [aplicando, setAplicando] = useState(false);
  const [erro, setErro] = useState('');
  if (!ponte) return null;
  const dados: InfoPastaDados | null | undefined = info.data;

  async function escolher() {
    setErro('');
    const r = await ponte!.dados.escolherPasta();
    if (r) setEscolhida(r);
  }

  async function aplicar(modo: 'copiar' | 'usar') {
    if (!escolhida) return;
    setAplicando(true);
    setErro('');
    const r = await ponte!.dados.aplicar({ pasta: escolhida.pasta, modo });
    if ('erro' in r) {
      setErro(r.erro);
      setAplicando(false);
    } else {
      toast.success('Pasta alterada. O LocaGest vai reiniciar.');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <HardDrive className="size-5 text-muted-foreground" aria-hidden />
          Local dos dados
        </CardTitle>
        <CardDescription>Pasta onde ficam o banco de dados e os arquivos deste computador.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {dados && (
          <div>
            <p className="text-sm text-muted-foreground">Pasta atual{dados.padrao ? ' (padrão)' : ''}</p>
            <p className="font-mono text-sm break-all">{dados.pasta}</p>
            {dados.emRede && <p className="mt-1 text-xs text-muted-foreground">Pasta em rede: o banco usa um modo mais lento, porém seguro para esse tipo de pasta.</p>}
          </div>
        )}

        <Button variant="outline" onClick={() => void escolher()} disabled={aplicando}>
          <FolderOpen data-icon="inline-start" />
          Escolher outra pasta
        </Button>

        {escolhida && (
          <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
            <div>
              <p className="text-sm text-muted-foreground">Pasta escolhida</p>
              <p className="font-mono text-sm break-all">{escolhida.pasta}</p>
            </div>
            {!escolhida.gravavel ? (
              <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                Não é possível gravar nesta pasta. Escolha outra ou confira a permissão de acesso.
              </p>
            ) : (
              <>
                <p className="flex items-start gap-1.5 text-sm">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                  <span>
                    O LocaGest só pode estar aberto em UM computador por vez nesta pasta. Se outro computador abrir o mesmo banco ao mesmo tempo, o sistema avisa e não deixa; ainda assim,
                    para usar o sistema em vários computadores, o mais seguro é manter o banco em um só computador e acessar por ele.
                    {escolhida.emRede && ' Pasta em rede deixa o sistema mais lento e depende da conexão estar sempre disponível.'}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {escolhida.temBanco ? (
                    <Button disabled={aplicando} onClick={() => void aplicar('usar')}>
                      {aplicando && <Loader2 className="animate-spin" />}
                      Usar os dados que já estão nesta pasta
                    </Button>
                  ) : (
                    <Button disabled={aplicando} onClick={() => void aplicar('copiar')}>
                      {aplicando && <Loader2 className="animate-spin" />}
                      Copiar os dados atuais para esta pasta
                    </Button>
                  )}
                  <Button variant="outline" disabled={aplicando} onClick={() => setEscolhida(null)}>
                    Cancelar
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {escolhida.temBanco
                    ? 'Esta pasta já tem um banco do LocaGest. Os dados atuais deste computador continuam onde estão, sem apagar nada.'
                    : 'Os dados atuais são copiados e continuam também na pasta de antes, como segurança. O LocaGest reinicia ao terminar.'}
                </p>
              </>
            )}
          </div>
        )}
        {erro && (
          <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {erro}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Configurações > Dados e backup: backup do banco e dos arquivos, restauração e (no desktop) a pasta onde ficam os dados. */
export function Dados() {
  return (
    <div className="max-w-xl space-y-6">
      <CartaoDoBackup />
      <CartaoDeRestauracao />
      <CartaoDaPasta />
    </div>
  );
}

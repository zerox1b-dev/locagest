import { LAYOUT_INICIO_PADRAO, ROTULO_BLOCO_INICIO, BLOCOS_INICIO, type BlocoInicio, type ConfiguracoesDto, type EmpresaDto, type EstadoAgendamentoBackup, type ItemLayoutInicio } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { Building2, Check, DatabaseBackup, LayoutDashboard, Plus, RotateCcw, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Carregando } from '@/componentes/Carregando';
import { GradeInicio, LARGURA_MINIMA_DA_GRADE } from '@/componentes/inicio/GradeInicio';
import { api } from '@/lib/api';
import { useAcoesDoLayout, useLayoutInicio } from '@/lib/inicio';
import { useSessao } from '@/lib/sessao';

/**
 * Lembretes para o administrador: a configuração inicial foi pulada (abre o assistente de novo) ou os dados da empresa seguem em branco
 * (os PDFs saem sem cabeçalho). Só um aparece por vez.
 */
function LembreteDaEmpresa() {
  const { usuario } = useSessao();
  const ehAdmin = usuario?.perfil === 'admin';
  const { data } = useQuery({ queryKey: ['empresa'], queryFn: () => api<EmpresaDto>('/empresa'), enabled: ehAdmin });
  const config = useQuery({ queryKey: ['configuracoes'], queryFn: () => api<ConfiguracoesDto>('/configuracoes'), enabled: ehAdmin });
  const backup = useQuery({ queryKey: ['backup-agendamento'], queryFn: () => api<EstadoAgendamentoBackup>('/backup/agendamento'), enabled: ehAdmin });
  if (!ehAdmin) return null;
  // Backup automático que falhou: avisa sempre, antes dos outros lembretes (dados sem cópia é o risco maior).
  if (backup.data?.ultimoResultado === 'erro') {
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">
        <p className="flex items-start gap-2">
          <DatabaseBackup className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>O último backup automático falhou. Confira a pasta escolhida.</span>
        </p>
        <Button variant="outline" size="sm" render={<Link to="/configuracoes/dados" />} nativeButton={false}>
          Ver backup
        </Button>
      </div>
    );
  }
  if (config.data?.configuracaoInicial === 'dispensada') {
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-4 py-2.5 text-sm">
        <p className="flex items-start gap-2">
          <Building2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>A configuração inicial ficou para depois. Complete os dados da empresa e os padrões para aproveitar melhor o sistema.</span>
        </p>
        <Button variant="outline" size="sm" render={<Link to="/configuracao-inicial" />} nativeButton={false}>
          Continuar a configuração
        </Button>
      </div>
    );
  }
  if (!data || data.preenchida) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-4 py-2.5 text-sm">
      <p className="flex items-start gap-2">
        <Building2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span>Os dados da empresa ainda não foram preenchidos.</span>
      </p>
      <Button variant="outline" size="sm" render={<Link to="/configuracoes/empresa" />} nativeButton={false}>
        Preencher agora
      </Button>
    </div>
  );
}

const ESPERA_PARA_SALVAR_MS = 600;

export function Inicio() {
  const { usuario } = useSessao();
  const primeiroNome = usuario?.nome.split(' ')[0];
  const ehAdmin = usuario?.perfil === 'admin';
  const { data: dto, isPending, error } = useLayoutInicio();
  const acoes = useAcoesDoLayout();

  // Arranjo em edição. Até a pessoa mexer, vale o que veio do servidor.
  const [local, setLocal] = useState<ItemLayoutInicio[] | null>(null);
  const [editando, setEditando] = useState(false);
  const [larguraDaTela, setLarguraDaTela] = useState(() => window.innerWidth);
  const itens = local ?? dto?.layout ?? null;
  const pendente = useRef<ItemLayoutInicio[] | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const salvarAgora = useCallback(() => {
    clearTimeout(temporizador.current);
    const aSalvar = pendente.current;
    pendente.current = null;
    if (aSalvar) acoes.salvar.mutate(aSalvar, { onError: (e) => toast.error(e.message) });
  }, [acoes.salvar]);

  /** Guarda o arranjo logo depois da última mexida (arrastar e redimensionar disparam várias vezes seguidas). */
  const mudar = useCallback(
    (novo: ItemLayoutInicio[]) => {
      setLocal(novo);
      pendente.current = novo;
      clearTimeout(temporizador.current);
      temporizador.current = setTimeout(salvarAgora, ESPERA_PARA_SALVAR_MS);
    },
    [salvarAgora],
  );

  // Ao sair da tela, não perde o que ainda esperava para ser salvo.
  useEffect(() => () => salvarAgora(), [salvarAgora]);
  useEffect(() => {
    const aoRedimensionar = () => setLarguraDaTela(window.innerWidth);
    window.addEventListener('resize', aoRedimensionar);
    return () => window.removeEventListener('resize', aoRedimensionar);
  }, []);

  const podePersonalizar = larguraDaTela >= LARGURA_MINIMA_DA_GRADE;
  const emEdicao = editando && podePersonalizar;
  const ocultos = itens ? BLOCOS_INICIO.filter((k) => !itens.some((i) => i.k === k)) : [];

  const ocultar = (k: BlocoInicio) => itens && mudar(itens.filter((i) => i.k !== k));
  const mostrar = (k: BlocoInicio) => {
    if (!itens) return;
    const padrao = LAYOUT_INICIO_PADRAO.find((i) => i.k === k)!;
    // Entra no fim da grade; a própria grade ajusta o resto.
    const fim = itens.reduce((m, i) => Math.max(m, i.y + i.h), 0);
    mudar([...itens, { k, x: 0, y: fim, w: padrao.w, h: padrao.h }]);
  };
  const aposRestaurar = (d: { layout: ItemLayoutInicio[] }) => {
    pendente.current = null;
    clearTimeout(temporizador.current);
    setLocal(d.layout);
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-[1.75rem] leading-tight font-semibold">Olá, {primeiroNome}</h1>
        {podePersonalizar && !emEdicao && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => setEditando(true)}>
            <LayoutDashboard data-icon="inline-start" />
            Personalizar
          </Button>
        )}
      </div>

      <LembreteDaEmpresa />

      {emEdicao && (
        <div role="region" aria-label="Personalizar a tela inicial" className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground">
          <p className="mr-auto min-w-60">Arraste um bloco para mudar de lugar e puxe o canto inferior direito para mudar o tamanho. As mudanças ficam salvas só para você.</p>
          <Button variant="outline" size="sm" onClick={() => acoes.restaurar.mutate(undefined, { onSuccess: (d) => (aposRestaurar(d), toast.success('Tela inicial restaurada.')), onError: (e) => toast.error(e.message) })}>
            <RotateCcw data-icon="inline-start" />
            Restaurar padrão
          </Button>
          {ehAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                itens &&
                acoes.salvarPadrao.mutate(itens, {
                  onSuccess: () => toast.success('Este arranjo agora é o padrão de quem ainda não personalizou.'),
                  onError: (e) => toast.error(e.message),
                })
              }
            >
              <Users data-icon="inline-start" />
              Usar como padrão de todos
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => {
              salvarAgora();
              setEditando(false);
            }}
          >
            <Check data-icon="inline-start" />
            Concluir
          </Button>
        </div>
      )}

      {isPending || !itens ? (
        error ? (
          <p role="alert" className="text-sm text-destructive">
            {error.message}
          </p>
        ) : (
          <Carregando />
        )
      ) : (
        <GradeInicio itens={itens} editando={emEdicao} aoMudar={mudar} aoOcultar={ocultar} />
      )}

      {emEdicao && ocultos.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          <span>Blocos ocultos:</span>
          {ocultos.map((k) => (
            <Button key={k} variant="outline" size="sm" onClick={() => mostrar(k)}>
              <Plus data-icon="inline-start" />
              {ROTULO_BLOCO_INICIO[k]}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

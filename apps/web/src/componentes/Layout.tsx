import type { Permissao } from '@locagest/shared';
import {
  Contact,
  FileSignature,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings,
  Sun,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type KeyboardEvent as TeclaReact, type PointerEvent as PonteiroReact } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Confirmar } from '@/componentes/Confirmar';
import { AjudaDeAtalhos } from '@/componentes/AtalhosDeTeclado';
import { AvisoAtualizacao } from '@/componentes/AvisoAtualizacao';
import { IconeApp, Marca } from '@/componentes/Marca';
import { RodapeVersao, SeloBeta } from '@/componentes/RodapeVersao';
import { SinoDeAvisos } from '@/componentes/avisos/SinoDeAvisos';
import { ponteDesktop } from '@/lib/desktop';
import { escolherModo, useModo } from '@/lib/modo';
import { useSessao } from '@/lib/sessao';
import { podeAlguma } from '@/lib/permissoes';
import { cn } from '@/lib/utils';

interface Item {
  para: string;
  rotulo: string;
  icone: LucideIcon;
  fim?: boolean;
  /** Aparece só para quem tem alguma destas permissões (o administrador sempre). */
  exige?: Permissao[];
}

const ITENS: Item[] = [
  { para: '/', rotulo: 'Início', icone: LayoutDashboard, fim: true },
  { para: '/orcamentos', rotulo: 'Orçamentos', icone: FileText },
  { para: '/contratos', rotulo: 'Contratos', icone: ScrollText },
  { para: '/modelos-contrato', rotulo: 'Modelos de contrato', icone: FileSignature },
  { para: '/clientes', rotulo: 'Clientes', icone: Contact },
  { para: '/produtos', rotulo: 'Produtos', icone: Package },
  { para: '/usuarios', rotulo: 'Usuários', icone: Users, exige: ['admin.usuarios'] },
  { para: '/configuracoes', rotulo: 'Configurações', icone: Settings, exige: ['admin.configuracoes', 'admin.dados', 'admin.auditoria'] },
];

const CHAVE_MENU = 'locagest.menu-recolhido';

/** A escolha da pessoa (menu recolhido ou não) fica neste navegador; sem armazenamento, o menu abre expandido. */
function lerMenuRecolhido(): boolean {
  try {
    return localStorage.getItem(CHAVE_MENU) === '1';
  } catch {
    return false;
  }
}

const CHAVE_LARGURA = 'locagest.menu-largura';
const LARGURA_PADRAO = 240;
const LARGURA_MIN = 200;
const LARGURA_MAX = 360;
const PASSO_TECLADO = 16;

const limitarLargura = (px: number) => Math.min(LARGURA_MAX, Math.max(LARGURA_MIN, Math.round(px)));

/** A largura escolhida fica neste navegador; sem armazenamento (ou valor estranho), vale a padrão. */
function lerLargura(): number {
  try {
    const n = Number(localStorage.getItem(CHAVE_LARGURA));
    return Number.isFinite(n) && n > 0 ? limitarLargura(n) : LARGURA_PADRAO;
  } catch {
    return LARGURA_PADRAO;
  }
}

export function Layout() {
  const { usuario, sair } = useSessao();
  const itens = ITENS.filter((i) => !i.exige || podeAlguma(usuario, ...i.exige));
  const modo = useModo();
  const desktop = ponteDesktop() !== undefined;

  // No desktop, os botões da janela seguem o tema do sistema.
  useEffect(() => {
    void ponteDesktop()?.janela?.aplicarTema(modo);
  }, [modo]);
  // Windows 11: o fundo do menu e da janela passa a ser o material Mica (transparente na tela, o Windows pinta).
  useEffect(() => {
    void ponteDesktop()?.janela?.material().then((tem) => document.documentElement.classList.toggle('mica', tem));
  }, []);
  // A preferência da pessoa (guardada no navegador) vale nas telas normais. Em Configurações o menu abre recolhido, para dar espaço
  // às duas colunas; dá para expandir ali, e isso vale só enquanto estiver em Configurações (ao sair, volta a preferência).
  const { pathname } = useLocation();
  const emConfiguracoes = pathname.startsWith('/configuracoes');
  const [preferenciaRecolhido, setPreferenciaRecolhido] = useState(lerMenuRecolhido);
  const [recolhidoNaConfig, setRecolhidoNaConfig] = useState(true);
  useEffect(() => {
    if (!emConfiguracoes) setRecolhidoNaConfig(true);
  }, [emConfiguracoes]);
  const recolhido = emConfiguracoes ? recolhidoNaConfig : preferenciaRecolhido;
  const [largura, setLargura] = useState(lerLargura);
  const [redimensionando, setRedimensionando] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  // Enquanto o Alt está apertado, o menu mostra o número do atalho (Alt + número) de cada item.
  const [altApertado, setAltApertado] = useState(false);
  const navegar = useNavigate();

  function guardarLargura(px: number) {
    try {
      localStorage.setItem(CHAVE_LARGURA, String(px));
    } catch {
      // Sem armazenamento: vale só até recarregar a página.
    }
  }

  function mudarLargura(px: number) {
    const nova = limitarLargura(px);
    setLargura(nova);
    guardarLargura(nova);
  }

  function arrastar(e: PonteiroReact<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setRedimensionando(true);
  }
  function aoArrastar(e: PonteiroReact<HTMLDivElement>) {
    if (redimensionando) setLargura(limitarLargura(e.clientX));
  }
  function soltar(e: PonteiroReact<HTMLDivElement>) {
    if (!redimensionando) return;
    setRedimensionando(false);
    guardarLargura(limitarLargura(e.clientX));
  }
  function teclasDaAlca(e: TeclaReact<HTMLDivElement>) {
    const passo = e.key === 'ArrowRight' ? PASSO_TECLADO : e.key === 'ArrowLeft' ? -PASSO_TECLADO : 0;
    if (passo) mudarLargura(largura + passo);
    else if (e.key === 'Home') mudarLargura(LARGURA_MIN);
    else if (e.key === 'End') mudarLargura(LARGURA_MAX);
    else return;
    e.preventDefault();
  }

  function alternarMenu() {
    const novo = !recolhido;
    if (emConfiguracoes) {
      setRecolhidoNaConfig(novo);
      return;
    }
    setPreferenciaRecolhido(novo);
    try {
      localStorage.setItem(CHAVE_MENU, novo ? '1' : '0');
    } catch {
      // Sem armazenamento (janela anônima, por exemplo): vale só até recarregar a página.
    }
  }

  // Atalhos: F1 ou ? (ajuda), Ctrl+B (menu) e Alt+número (ir para a página do menu). O "?" fica quieto dentro de campos e com janela aberta;
  // Ctrl+B também (no editor de texto do modelo ele é negrito); F1 e Alt+número valem sempre.
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      const alvo = e.target as HTMLElement | null;
      const digitando = !!alvo && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName));
      const janelaAberta = !!document.querySelector('[role="dialog"], [role="alertdialog"]');
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'b') {
        if (!digitando && !janelaAberta) {
          e.preventDefault();
          alternarMenu();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey) return;
      if (e.key === 'F1') {
        e.preventDefault();
        setAjuda((a) => !a);
        return;
      }
      const numero = /^Digit([1-9])$/.exec(e.code)?.[1];
      if (e.altKey && numero && !janelaAberta) {
        const item = itens[Number(numero) - 1];
        if (item) {
          e.preventDefault();
          navegar(item.para);
        }
        return;
      }
      if (e.altKey || digitando || janelaAberta) return;
      if (e.key === '?') setAjuda(true);
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  });

  useEffect(() => {
    const aoApertar = (e: KeyboardEvent) => e.key === 'Alt' && setAltApertado(true);
    const aoSoltar = (e: KeyboardEvent) => e.key === 'Alt' && setAltApertado(false);
    const aoPerderFoco = () => setAltApertado(false);
    window.addEventListener('keydown', aoApertar);
    window.addEventListener('keyup', aoSoltar);
    window.addEventListener('blur', aoPerderFoco);
    return () => {
      window.removeEventListener('keydown', aoApertar);
      window.removeEventListener('keyup', aoSoltar);
      window.removeEventListener('blur', aoPerderFoco);
    };
  }, []);

  const atalhos = [
    { descricao: 'Recolher ou expandir o menu', teclas: ['Ctrl', 'B'] },
    { descricao: 'Ir para uma página do menu', teclas: ['Alt', `1 a ${itens.length}`] },
    { descricao: 'Mostrar esta ajuda', teclas: ['F1'] },
  ];

  const iniciais = (usuario?.nome ?? '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

  return (
    <div
      className={cn(
        'min-h-screen bg-mica md:grid md:h-screen md:overflow-hidden',
        // Sem animação enquanto arrasta, para a barra acompanhar o mouse.
        !redimensionando && 'md:transition-[grid-template-columns] md:duration-200',
        redimensionando && 'select-none',
        recolhido && 'md:grid-cols-[3.5rem_1fr]',
      )}
      style={recolhido ? undefined : { gridTemplateColumns: `${largura}px 1fr` }}
    >
      <aside className="relative flex flex-col bg-sidebar md:h-screen md:overflow-hidden">
        {/* Desktop: a faixa de cima é a barra de título (32 px), por onde se arrasta a janela. */}
        <div
          className={cn(
            'flex items-center gap-2.5 px-3 pt-3 pb-2 md:pt-4',
            desktop && 'arrastar-janela md:pt-10',
            recolhido ? 'md:flex-col md:justify-center md:gap-2 md:px-0' : 'md:px-4',
          )}
        >
          <IconeApp className={cn('shrink-0', !recolhido && 'md:hidden')} />
          <Marca className={cn('text-foreground', recolhido && 'md:hidden')} />
          <SeloBeta className={cn(recolhido && 'md:hidden')} />
          <Button
            variant="ghost"
            size="icon-sm"
            className={cn('ml-auto hidden text-muted-foreground md:inline-flex', recolhido && 'md:ml-0')}
            onClick={alternarMenu}
            aria-label={recolhido ? 'Expandir o menu' : 'Recolher o menu'}
            aria-expanded={!recolhido}
            aria-controls="menu-principal"
            title={recolhido ? 'Expandir o menu' : 'Recolher o menu'}
          >
            {recolhido ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        </div>
        <nav id="menu-principal" aria-label="Principal" className="flex gap-0.5 overflow-x-auto px-2 pb-2 md:flex-1 md:flex-col md:overflow-y-auto md:pt-1 md:pb-0">
          {itens.map(({ para, rotulo, icone: Icone, fim }, i) => (
            <NavLink
              key={para}
              to={para}
              end={fim}
              title={`${rotulo} (Alt+${i + 1})`}
              className={({ isActive }) =>
                cn(
                  'relative flex h-9 shrink-0 items-center gap-3 rounded-md px-2.5 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent',
                  recolhido && 'md:justify-center md:px-0',
                  isActive && 'bg-sidebar-accent font-medium [&>svg]:text-primary',
                )
              }
            >
              <Icone className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className={cn(recolhido && 'md:sr-only')}>{rotulo}</span>
              {altApertado && i < 9 && (
                <kbd
                  aria-hidden
                  className={cn(
                    // Fora do fluxo, para o texto do item não quebrar de linha quando o número aparece.
                    'absolute top-1/2 right-2 flex size-5 -translate-y-1/2 items-center justify-center rounded bg-primary font-sans text-xs font-semibold text-primary-foreground tabular-nums',
                    // Menu recolhido: o número vai para o canto do ícone.
                    recolhido && 'md:top-1 md:right-1 md:size-4 md:translate-y-0 md:text-[0.65rem]',
                  )}
                >
                  {i + 1}
                </kbd>
              )}
            </NavLink>
          ))}
        </nav>
        {/* Base do menu: ferramentas e a pessoa logada (como o perfil do app Configurações do Windows). */}
        <div className={cn('flex flex-col gap-1 border-t border-sidebar-border p-2', recolhido && 'md:items-center')}>
          <div className={cn('flex items-center gap-0.5', recolhido && 'md:flex-col')}>
            <SinoDeAvisos />
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground"
              onClick={() => escolherModo(modo === 'escuro' ? 'claro' : 'escuro')}
              aria-label={modo === 'escuro' ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'}
              title={modo === 'escuro' ? 'Modo claro' : 'Modo escuro'}
            >
              {modo === 'escuro' ? <Sun /> : <Moon />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground"
              nativeButton={false}
              render={<NavLink to="/minha-senha" />}
              aria-label="Trocar minha senha"
              title="Trocar minha senha"
            >
              <KeyRound />
            </Button>
          </div>
          <div className={cn('flex items-center gap-2.5 rounded-md px-1.5 py-1', recolhido && 'md:flex-col md:px-0')}>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground" aria-hidden>
              {iniciais}
            </span>
            <div className={cn('min-w-0 flex-1 leading-tight', recolhido && 'md:sr-only')}>
              <p className="truncate text-sm">{usuario?.nome}</p>
              <p className="text-xs text-muted-foreground">{usuario?.perfil === 'admin' ? 'Administrador' : (usuario?.perfilAcesso ?? 'Usuário')}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setConfirmandoSaida(true)} aria-label="Sair" title="Sair">
              <LogOut />
            </Button>
          </div>
        </div>
        {!recolhido && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Largura do menu lateral"
            aria-valuemin={LARGURA_MIN}
            aria-valuemax={LARGURA_MAX}
            aria-valuenow={largura}
            tabIndex={0}
            title="Arraste para mudar a largura (duplo clique restaura)"
            onPointerDown={arrastar}
            onPointerMove={aoArrastar}
            onPointerUp={soltar}
            onPointerCancel={soltar}
            onDoubleClick={() => mudarLargura(LARGURA_PADRAO)}
            onKeyDown={teclasDaAlca}
            className={cn(
              'absolute inset-y-0 right-0 z-20 hidden w-1.5 cursor-col-resize touch-none transition-colors hover:bg-primary/40 focus-visible:bg-primary/60 focus-visible:outline-none md:block',
              redimensionando && 'bg-primary/60',
            )}
          />
        )}
      </aside>

      {/* Conteúdo numa superfície própria, com o canto de cima arredondado, sobre o fundo (Mica) do menu. */}
      <div className="relative flex min-w-0 flex-col md:h-screen md:overflow-hidden">
        {/* Faixa para arrastar a janela, atrás dos botões de minimizar, maximizar e fechar. */}
        {desktop && <div className="arrastar-janela absolute inset-x-0 top-0 z-10 hidden h-8 md:block" aria-hidden />}
        <div className={cn('flex min-h-0 flex-1 flex-col overflow-auto bg-superficie md:rounded-tl-xl md:border-t md:border-l md:border-border', desktop && 'md:mt-8')}>
          <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-9 md:py-8">
            <AvisoAtualizacao />
            <Outlet />
          </main>
          <footer className="px-4 py-3 md:px-9">
            <RodapeVersao linhaUnica className="text-center" />
          </footer>
        </div>
      </div>
      <Confirmar
        aberto={confirmandoSaida}
        titulo="Sair do LocaGest?"
        descricao="Você vai precisar entrar de novo com o seu login e a senha. O que estiver sem salvar nesta tela será perdido."
        rotuloConfirmar="Sair"
        tom="normal"
        aoConfirmar={() => {
          setConfirmandoSaida(false);
          void sair();
        }}
        aoFechar={() => setConfirmandoSaida(false)}
      />
      <AjudaDeAtalhos aberta={ajuda} aoMudar={setAjuda} atalhos={atalhos} />
    </div>
  );
}

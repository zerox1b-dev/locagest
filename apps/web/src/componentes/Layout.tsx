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
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AjudaDeAtalhos } from '@/componentes/AtalhosDeTeclado';
import { RodapeVersao } from '@/componentes/RodapeVersao';
import { SinoDeAvisos } from '@/componentes/avisos/SinoDeAvisos';
import { escolherModo, useModo } from '@/lib/modo';
import { useSessao } from '@/lib/sessao';
import { cn } from '@/lib/utils';

interface Item {
  para: string;
  rotulo: string;
  icone: LucideIcon;
  fim?: boolean;
  soAdmin?: boolean;
}

const ITENS: Item[] = [
  { para: '/', rotulo: 'Início', icone: LayoutDashboard, fim: true },
  { para: '/orcamentos', rotulo: 'Orçamentos', icone: FileText },
  { para: '/contratos', rotulo: 'Contratos', icone: ScrollText },
  { para: '/modelos-contrato', rotulo: 'Modelos de contrato', icone: FileSignature },
  { para: '/clientes', rotulo: 'Clientes', icone: Contact },
  { para: '/produtos', rotulo: 'Produtos', icone: Package },
  { para: '/usuarios', rotulo: 'Usuários', icone: Users, soAdmin: true },
  { para: '/configuracoes', rotulo: 'Configurações', icone: Settings, soAdmin: true },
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

export function Layout() {
  const { usuario, sair, semLogin } = useSessao();
  const itens = ITENS.filter((i) => (!i.soAdmin || usuario?.perfil === 'admin') && !(semLogin && i.para === '/usuarios'));
  const modo = useModo();
  const [recolhido, setRecolhido] = useState(lerMenuRecolhido);
  const [ajuda, setAjuda] = useState(false);
  const navegar = useNavigate();

  function alternarMenu() {
    const novo = !recolhido;
    setRecolhido(novo);
    try {
      localStorage.setItem(CHAVE_MENU, novo ? '1' : '0');
    } catch {
      // Sem armazenamento (janela anônima, por exemplo): vale só até recarregar a página.
    }
  }

  // Atalhos: F1 ou ? (ajuda), B (menu) e Alt+número (ir para a página do menu). As teclas soltas ficam quietas
  // dentro de campos e com janela aberta; F1 e Alt+número valem sempre.
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      const alvo = e.target as HTMLElement | null;
      const digitando = !!alvo && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName));
      const janelaAberta = !!document.querySelector('[role="dialog"], [role="alertdialog"]');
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
      else if (e.key.toLowerCase() === 'b') alternarMenu();
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  });

  const atalhos = [
    { descricao: 'Recolher ou expandir o menu lateral', teclas: ['B'] },
    { descricao: 'Ir para a página do menu (1 = Início, 2 = Orçamentos…)', teclas: ['Alt', '1 a ' + itens.length] },
    { descricao: 'Mostrar esta ajuda', teclas: ['F1'] },
  ];

  return (
    <div
      className={cn(
        'min-h-screen md:grid md:transition-[grid-template-columns] md:duration-200',
        recolhido ? 'md:grid-cols-[4rem_1fr]' : 'md:grid-cols-[15rem_1fr]',
      )}
    >
      <aside className="border-b border-sidebar-border bg-sidebar md:flex md:min-h-screen md:flex-col md:overflow-hidden md:border-r md:border-b-0">
        <div
          className={cn(
            'flex h-14 items-center gap-2 px-4 md:h-16',
            // Recolhido: logotipo e botão empilhados e centralizados na coluna estreita.
            recolhido ? 'md:h-auto md:flex-col md:justify-center md:gap-1 md:px-0 md:py-3' : 'md:px-5',
          )}
        >
          <Warehouse className="size-5 shrink-0 text-primary" aria-hidden />
          <span className={cn('text-base font-semibold tracking-tight', recolhido && 'md:sr-only')}>LocaGest</span>
          <Button
            variant="ghost"
            size="icon-sm"
            className={cn('hidden text-muted-foreground md:inline-flex', recolhido ? 'md:ml-0' : 'md:ml-auto')}
            onClick={alternarMenu}
            aria-label={recolhido ? 'Expandir o menu' : 'Recolher o menu'}
            aria-expanded={!recolhido}
            aria-controls="menu-principal"
            title={recolhido ? 'Expandir o menu' : 'Recolher o menu'}
          >
            {recolhido ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        </div>
        <nav id="menu-principal" aria-label="Principal" className="flex gap-1 overflow-x-auto px-3 pb-2 md:flex-col md:pt-3 md:pb-0">
          {itens.map(({ para, rotulo, icone: Icone, fim }, i) => (
            <NavLink
              key={para}
              to={para}
              end={fim}
              title={`${rotulo} (Alt+${i + 1})`}
              className={({ isActive }) =>
                cn(
                  'flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent',
                  recolhido && 'md:justify-center md:px-0',
                  isActive && 'bg-sidebar-accent text-sidebar-accent-foreground',
                )
              }
            >
              <Icone className="size-4 shrink-0" aria-hidden />
              <span className={cn(recolhido && 'md:sr-only')}>{rotulo}</span>
            </NavLink>
          ))}
        </nav>
        {!semLogin && (
          <div
            className={cn(
              'flex items-center gap-2 border-t border-sidebar-border px-4 py-3 md:mt-auto',
              recolhido && 'md:flex-col md:px-0',
            )}
          >
            <div className={cn('min-w-0 flex-1 leading-tight', recolhido && 'md:sr-only')}>
              <p className="truncate text-sm font-medium">{usuario?.nome}</p>
              <p className="text-xs text-muted-foreground">{usuario?.perfil === 'admin' ? 'Administrador' : 'Usuário'}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => void sair()} aria-label="Sair" title="Sair">
              <LogOut />
            </Button>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex h-14 items-center justify-end gap-2 border-b bg-card px-4 md:h-16 md:px-8">
          <SinoDeAvisos />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => escolherModo(modo === 'escuro' ? 'claro' : 'escuro')}
            aria-label={modo === 'escuro' ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'}
            title={modo === 'escuro' ? 'Modo claro' : 'Modo escuro'}
          >
            {modo === 'escuro' ? <Sun /> : <Moon />}
          </Button>
          <Button variant="ghost" size="icon" nativeButton={false} render={<NavLink to="/minha-senha" />} aria-label="Trocar minha senha" title="Trocar minha senha">
            <KeyRound />
          </Button>
        </header>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
        <footer className="border-t px-4 py-3 md:px-8">
          <RodapeVersao linhaUnica className="text-center" />
        </footer>
      </div>
      <AjudaDeAtalhos aberta={ajuda} aoMudar={setAjuda} atalhos={atalhos} />
    </div>
  );
}

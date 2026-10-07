import { Contact, FileSignature, FileText, KeyRound, LayoutDashboard, LogOut, Package, Users, Warehouse, type LucideIcon } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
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
  { para: '/modelos-contrato', rotulo: 'Modelos de contrato', icone: FileSignature },
  { para: '/clientes', rotulo: 'Clientes', icone: Contact },
  { para: '/produtos', rotulo: 'Produtos', icone: Package },
  { para: '/usuarios', rotulo: 'Usuários', icone: Users, soAdmin: true },
];

export function Layout() {
  const { usuario, sair } = useSessao();
  const itens = ITENS.filter((i) => !i.soAdmin || usuario?.perfil === 'admin');

  return (
    <div className="min-h-screen md:grid md:grid-cols-[15rem_1fr]">
      <aside className="border-b border-sidebar-border bg-sidebar md:flex md:min-h-screen md:flex-col md:border-r md:border-b-0">
        <div className="flex h-14 items-center gap-2 px-4 md:h-16 md:px-5">
          <Warehouse className="size-5 text-primary" aria-hidden />
          <span className="text-base font-semibold tracking-tight">LocaGest</span>
        </div>
        <nav aria-label="Principal" className="flex gap-1 overflow-x-auto px-3 pb-2 md:flex-col md:pb-0">
          {itens.map(({ para, rotulo, icone: Icone, fim }) => (
            <NavLink
              key={para}
              to={para}
              end={fim}
              className={({ isActive }) =>
                cn(
                  'flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent',
                  isActive && 'bg-sidebar-accent text-sidebar-accent-foreground',
                )
              }
            >
              <Icone className="size-4" aria-hidden />
              {rotulo}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex h-14 items-center justify-end gap-2 border-b bg-card px-4 md:h-16 md:px-8">
          <div className="mr-2 text-right leading-tight">
            <p className="text-sm font-medium">{usuario?.nome}</p>
            <p className="text-xs text-muted-foreground">
              {usuario?.perfil === 'admin' ? 'Administrador' : 'Usuário'}
            </p>
          </div>
          <Button variant="ghost" size="icon" nativeButton={false} render={<NavLink to="/minha-senha" />} aria-label="Trocar minha senha" title="Trocar minha senha">
            <KeyRound />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => void sair()} aria-label="Sair" title="Sair">
            <LogOut />
          </Button>
        </header>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

import { Building2, Download, History, KeyRound, Mail, Palette, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { ponteDesktop } from '@/lib/desktop';
import { cn } from '@/lib/utils';

const ABAS: { para: string; rotulo: string; icone: LucideIcon; soDesktop?: boolean }[] = [
  { para: 'empresa', rotulo: 'Empresa', icone: Building2 },
  { para: 'aparencia', rotulo: 'Aparência', icone: Palette },
  { para: 'padroes', rotulo: 'Padrões do sistema', icone: SlidersHorizontal },
  { para: 'email', rotulo: 'E-mail de recuperação', icone: Mail },
  { para: 'licenca', rotulo: 'Licença', icone: KeyRound, soDesktop: true },
  { para: 'atualizacao', rotulo: 'Atualização', icone: Download, soDesktop: true },
  { para: 'auditoria', rotulo: 'Auditoria', icone: History },
];

/** Moldura das Configurações (só o administrador chega aqui): abas e o conteúdo de cada uma. */
export function LayoutConfiguracoes() {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
      <nav aria-label="Configurações" className="mt-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b">
        {ABAS.filter((a) => !a.soDesktop || ponteDesktop()).map(({ para, rotulo, icone: Icone }) => (
          <NavLink
            key={para}
            to={para}
            className={({ isActive }) =>
              cn(
                '-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                isActive ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              )
            }
          >
            <Icone className="size-4" aria-hidden />
            {rotulo}
          </NavLink>
        ))}
      </nav>
      <div className="mt-6">
        <Outlet />
      </div>
    </div>
  );
}

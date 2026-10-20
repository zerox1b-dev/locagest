import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ponteDesktop } from '@/lib/desktop';
import { useSessao } from '@/lib/sessao';
import { cn } from '@/lib/utils';
import { gruposVisiveis, todasAsSecoes } from './secoes';

/**
 * Moldura das Configurações (o administrador, ou quem o perfil libera: cada seção segue a sua permissão): as seções ficam sempre numa coluna à esquerda e a seção
 * escolhida ocupa o resto da largura, como no app Configurações do Windows.
 */
export function LayoutConfiguracoes() {
  const { pathname } = useLocation();
  const { usuario } = useSessao();
  const grupos = gruposVisiveis(ponteDesktop() !== undefined, usuario);
  const atual = todasAsSecoes().find((s) => pathname.replace(/\/+$/, '').endsWith(`/configuracoes/${s.para}`));

  return (
    <div>
      <h1 className="text-[1.75rem] leading-tight font-semibold">Configurações</h1>
      <div className="mt-6 grid gap-6 md:grid-cols-[13.5rem_minmax(0,1fr)] md:gap-10">
        <nav aria-label="Seções" className="md:sticky md:top-0 md:self-start">
          {grupos.map((grupo, i) => (
            <div key={grupo.titulo} className={cn('flex flex-wrap gap-0.5 md:flex-col', i > 0 && 'md:mt-4')}>
              <p className="hidden px-2.5 pb-1 text-xs text-muted-foreground md:block">{grupo.titulo}</p>
              {grupo.secoes.map(({ para, rotulo, icone: Icone }) => (
                <NavLink
                  key={para}
                  to={para}
                  className={({ isActive }) =>
                    cn(
                      'flex h-9 items-center gap-3 rounded-md px-2.5 text-sm transition-colors hover:bg-accent',
                      isActive && 'bg-accent font-medium [&>svg]:text-primary',
                    )
                  }
                >
                  <Icone className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  {rotulo}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="min-w-0">
          {atual && (
            <header className="mb-5">
              <h2 className="text-xl font-semibold">{atual.rotulo}</h2>
              <p className="text-sm text-muted-foreground">{atual.descricao}</p>
            </header>
          )}
          <Outlet />
        </div>
      </div>
    </div>
  );
}

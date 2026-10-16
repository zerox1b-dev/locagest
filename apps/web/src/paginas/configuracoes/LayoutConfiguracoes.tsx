import { ArrowLeft } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { todasAsSecoes } from './secoes';

/**
 * Moldura das Configurações (só o administrador chega aqui). Na raiz mostra a lista de seções (rota index);
 * dentro de uma seção, o título dela com o caminho de volta para a lista.
 */
export function LayoutConfiguracoes() {
  const { pathname } = useLocation();
  const atual = todasAsSecoes().find((s) => pathname.replace(/\/+$/, '').endsWith(`/configuracoes/${s.para}`));

  if (!atual) return <Outlet />;
  return (
    <div>
      <Link to="/configuracoes" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Configurações
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{atual.rotulo}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{atual.descricao}</p>
      <div className="mt-6">
        <Outlet />
      </div>
    </div>
  );
}

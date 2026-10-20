import { temPermissao, type Permissao, type UsuarioDto } from '@locagest/shared';
import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSessao } from '@/lib/sessao';

/** O usuário pode fazer isto? O administrador sempre; os demais, só o que o perfil de acesso marca. A trava de verdade é a do servidor. */
export const pode = (usuario: UsuarioDto | null | undefined, permissao: Permissao): boolean =>
  usuario?.perfil === 'admin' || temPermissao(usuario?.permissoes, permissao);

export const podeAlguma = (usuario: UsuarioDto | null | undefined, ...permissoes: Permissao[]): boolean => permissoes.some((p) => pode(usuario, p));

/** Para esconder ou desabilitar botões: `const podeExcluir = usePode('produtos.excluir')`. */
export function usePode(permissao: Permissao): boolean {
  const { usuario } = useSessao();
  return pode(usuario, permissao);
}

/** Aviso no lugar de uma tela que o perfil de acesso não libera. */
export function SemPermissao() {
  return (
    <div role="alert" className="mx-auto mt-16 flex max-w-md flex-col items-center gap-3 text-center">
      <ShieldAlert className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="text-xl font-semibold">Sem permissão para esta tela</h1>
      <p className="text-sm text-muted-foreground">O seu perfil de acesso não libera isto. Se precisar, peça ao administrador do sistema.</p>
    </div>
  );
}

/** Mostra a tela só para quem tem a permissão (uma das listadas); senão, o aviso. */
export function Protegida({ permissao, children }: { permissao: Permissao | Permissao[]; children: ReactNode }) {
  const { usuario } = useSessao();
  const lista = Array.isArray(permissao) ? permissao : [permissao];
  return podeAlguma(usuario, ...lista) ? <>{children}</> : <SemPermissao />;
}

import type { LoginInput, SessaoDto, UsuarioDto } from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { api, ApiError } from './api';

interface SessaoContexto {
  usuario: UsuarioDto | null;
  /** Instalação desktop "sem login": sem tela de entrada, botão de sair nem gestão de usuários. */
  carregando: boolean;
  entrar(dados: LoginInput): Promise<UsuarioDto>;
  sair(): Promise<void>;
  atualizar(usuario: UsuarioDto): void;
}

const Contexto = createContext<SessaoContexto | null>(null);
const CHAVE = ['sessao'] as const;

export function SessaoProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();

  const consulta = useQuery({
    queryKey: CHAVE,
    queryFn: async () => {
      try {
        return await api<SessaoDto>('/auth/me');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    // As permissões podem mudar (o administrador edita o perfil): confere de novo ao voltar para a janela.
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const login = useMutation({
    mutationFn: (dados: LoginInput) => api<SessaoDto>('/auth/login', { corpo: dados }),
    onSuccess: (sessao) => qc.setQueryData(CHAVE, sessao),
  });

  const logout = useMutation({
    mutationFn: () => api('/auth/logout', { metodo: 'POST', corpo: {} }),
    onSuccess: () => qc.clear(),
  });

  const valor: SessaoContexto = {
    usuario: consulta.data?.usuario ?? null,
    carregando: consulta.isPending,
    entrar: async (dados) => (await login.mutateAsync(dados)).usuario,
    sair: async () => {
      await logout.mutateAsync();
      qc.setQueryData(CHAVE, null);
    },
    atualizar: (usuario) => qc.setQueryData<SessaoDto>(CHAVE, { usuario }),
  };

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSessao(): SessaoContexto {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error('useSessao fora do SessaoProvider');
  return ctx;
}

import type { ErroApi } from '@locagest/shared';

export class ApiError extends Error {
  constructor(
    mensagem: string,
    public readonly status: number,
    public readonly campos: Record<string, string> = {},
  ) {
    super(mensagem);
    this.name = 'ApiError';
  }
}

/** Chamada à API do mesmo endereço (`/api/...`); o cookie de sessão vai junto. */
export async function api<T = void>(
  caminho: string,
  opcoes: { metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE'; corpo?: unknown } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${caminho}`, {
      method: opcoes.metodo ?? (opcoes.corpo === undefined ? 'GET' : 'POST'),
      headers: opcoes.corpo === undefined ? undefined : { 'content-type': 'application/json' },
      body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError('Não foi possível falar com o servidor. Confira a rede e tente de novo.', 0);
  }

  if (res.status === 204) return undefined as T;

  const dados: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const erro = (dados ?? {}) as Partial<ErroApi>;
    throw new ApiError(erro.erro ?? 'Algo deu errado. Tente novamente.', res.status, erro.campos);
  }
  return dados as T;
}

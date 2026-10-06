export class ErroNegocio extends Error {
  constructor(
    mensagem: string,
    public readonly status: number = 400,
    public readonly campos?: Record<string, string>,
  ) {
    super(mensagem);
    this.name = 'ErroNegocio';
  }
}

export const naoAutenticado = () => new ErroNegocio('Faça login para continuar.', 401);
export const semPermissao = () => new ErroNegocio('Você não tem permissão para fazer isso.', 403);
export const naoEncontrado = (o = 'Registro') => new ErroNegocio(`${o} não encontrado.`, 404);

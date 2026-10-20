import type { Permissao } from '@locagest/shared';
import type { FastifyRequest } from 'fastify';
import { semPermissao } from '../../erros';

/** O administrador faz tudo; os demais só o que o perfil de acesso marca. */
export function podeFazer(req: FastifyRequest, permissao: Permissao): boolean {
  return req.usuario?.perfil === 'admin' || req.permissoes?.has(permissao) === true;
}

/** Barra a rota para quem não tem a permissão (use em `preHandler`). A trava vale no servidor, não só na tela. */
export const exigir = (permissao: Permissao) => async (req: FastifyRequest) => {
  if (!podeFazer(req, permissao)) throw semPermissao();
};

/** Como `exigir`, mas basta ter uma das permissões (por exemplo, quem cadastra produtos também mexe nas unidades do produto novo). */
export const exigirUma = (...permissoes: Permissao[]) => async (req: FastifyRequest) => {
  if (!permissoes.some((p) => podeFazer(req, p))) throw semPermissao();
};

/** Só o administrador de verdade (perfis de acesso, por exemplo, nunca se liberam a um perfil). */
export async function soAdministrador(req: FastifyRequest): Promise<void> {
  if (req.usuario?.perfil !== 'admin') throw semPermissao();
}

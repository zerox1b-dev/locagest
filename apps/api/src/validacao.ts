import type { ZodType } from 'zod';
import { ErroNegocio } from './erros';

/** Valida a entrada no servidor; erro vira 400 com mensagem por campo. */
export function validar<T>(schema: ZodType<T>, dados: unknown): T {
  const r = schema.safeParse(dados);
  if (r.success) return r.data;
  const campos: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const chave = issue.path.join('.') || '_';
    campos[chave] ??= issue.message;
  }
  const primeira = r.error.issues[0]?.message ?? 'Dados inválidos.';
  throw new ErroNegocio(primeira, 400, campos);
}

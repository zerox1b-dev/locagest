import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';

// Só sob o vitest (variável `VITEST`, que não existe em produção) o hash usa parâmetros leves: cada teste cria
// usuários, e com os parâmetros fortes a suíte fica lenta e estoura o tempo quando roda junto com as outras.
const PARAMETROS_DE_TESTE = process.env.VITEST ? { memoryCost: 1024, timeCost: 2, parallelism: 1 } : {};

export const gerarHash = (senha: string) => argon2.hash(senha, { type: argon2.argon2id, ...PARAMETROS_DE_TESTE });

export async function conferirSenha(hash: string, senha: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, senha);
  } catch {
    return false;
  }
}

/** Senha provisória aleatória, sem caracteres ambíguos (0/O, 1/l/I). */
export function gerarSenhaProvisoria(tamanho = 14): string {
  const alfabeto = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(tamanho);
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join('');
}

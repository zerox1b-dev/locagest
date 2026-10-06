import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';

export const gerarHash = (senha: string) => argon2.hash(senha, { type: argon2.argon2id });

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

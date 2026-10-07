import type { ClienteRow } from '../../db/schema';

/** "Rua A, 10 - Apto 2 - Centro - Curitiba/PR - 80000000", só com o que existir (para PDFs). */
export function enderecoEmLinha(c: Pick<ClienteRow, 'logradouro' | 'numero' | 'complemento' | 'bairro' | 'cidade' | 'uf' | 'cep'>): string {
  const rua = [c.logradouro, c.numero].filter(Boolean).join(', ');
  const cidade = [c.cidade, c.uf].filter(Boolean).join('/');
  return [rua, c.complemento, c.bairro, cidade, c.cep].filter(Boolean).join(' - ');
}

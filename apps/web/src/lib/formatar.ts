import { formatarCep } from '@locagest/shared';

export const formatarDataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Aceita data ("2026-10-06") ou data e hora ISO; a data pura não sofre deslocamento de fuso. */
export function formatarData(iso: string): string {
  const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (dia) return `${dia[3]}/${dia[2]}/${dia[1]}`;
  return new Date(iso).toLocaleDateString('pt-BR');
}

export const plural = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

/** "Rua A, 10 - Centro, São Paulo/SP - 01001-000", só com o que existir. */
export function enderecoEmLinha(e: {
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
}): string {
  const rua = [e.logradouro, e.numero].filter(Boolean).join(', ');
  const cidade = [e.cidade, e.uf].filter(Boolean).join('/');
  return [rua, e.complemento, e.bairro, cidade, e.cep ? formatarCep(e.cep) : null].filter(Boolean).join(' - ');
}

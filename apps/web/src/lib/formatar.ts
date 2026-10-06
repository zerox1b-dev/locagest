export const formatarDataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export const formatarData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

export const plural = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

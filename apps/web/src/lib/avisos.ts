import type { FaixaDeVencimento } from '@locagest/shared';

/** Cores de cada faixa de urgência (vencido e hoje em vermelho, até 7 dias em âmbar, o resto neutro). */
export const ESTILO_DA_FAIXA: Record<FaixaDeVencimento, { ponto: string; texto: string }> = {
  vencido: { ponto: 'bg-danger', texto: 'text-danger' },
  hoje: { ponto: 'bg-danger', texto: 'text-danger' },
  urgente: { ponto: 'bg-warning', texto: 'text-warning' },
  proximo: { ponto: 'bg-primary', texto: 'text-foreground' },
  normal: { ponto: 'bg-muted-foreground/50', texto: 'text-muted-foreground' },
};

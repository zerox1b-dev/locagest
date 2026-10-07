import { z } from 'zod';

/** Dias antes do vencimento em que o sistema avisa (0 = no dia). Padrão de instalação; o administrador pode mudar. */
export const MARCOS_PADRAO: readonly number[] = [30, 15, 7, 5, 3, 2, 1, 0];

/**
 * Lê uma lista de marcos digitada ou gravada ("30, 15, 7, 0"): números inteiros de 0 a 365, sem repetir,
 * do maior para o menor. Devolve null se algum item não for um número válido ou se a lista ficar vazia.
 */
export function interpretarMarcos(texto: string): number[] | null {
  const partes = texto
    .split(/[,;\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (partes.length === 0) return null;
  const numeros: number[] = [];
  for (const p of partes) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n > 365) return null;
    numeros.push(n);
  }
  return [...new Set(numeros)].sort((a, b) => b - a);
}

/** Em que faixa de urgência um contrato ativo está, pelos dias que faltam para o vencimento. */
export type FaixaDeVencimento = 'vencido' | 'hoje' | 'urgente' | 'proximo' | 'normal';

export const faixaDeVencimento = (diasRestantes: number): FaixaDeVencimento =>
  diasRestantes < 0 ? 'vencido' : diasRestantes === 0 ? 'hoje' : diasRestantes <= 7 ? 'urgente' : diasRestantes <= 15 ? 'proximo' : 'normal';

/** "Vence em 3 dias", "Vence hoje", "Vencido há 2 dias". */
export function textoDoPrazo(diasRestantes: number): string {
  const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
  if (diasRestantes < 0) return `Vencido há ${dias(-diasRestantes)}`;
  if (diasRestantes === 0) return 'Vence hoje';
  return `Vence em ${dias(diasRestantes)}`;
}

export const listarAvisosSchema = z.object({
  limite: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListarAvisosParams = z.infer<typeof listarAvisosSchema>;

export interface AvisoDto {
  id: number;
  contratoId: number;
  contratoNumero: string;
  clienteId: number;
  clienteNome: string;
  /** Marco que gerou o aviso (30 = faltavam 30 dias; 0 = no dia). */
  marcoDias: number;
  vencimentoEm: string;
  /** Dias que faltam hoje (negativo se já venceu): o texto sempre reflete a situação de agora. */
  diasRestantes: number;
  faixa: FaixaDeVencimento;
  lido: boolean;
  criadoEm: string;
}

export interface AvisosDto {
  /** Avisos não lidos de contratos que ainda estão ativos, no vencimento atual. */
  naoLidos: number;
  /** Os mais recentes (não lidos primeiro). */
  itens: AvisoDto[];
}

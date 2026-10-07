import { hojeIso, relogioDoSistema, type Relogio } from '../sistema/relogio';
import type { AvisosServico } from './servico';

export interface Agendador {
  /** Roda a verificação se ela ainda não rodou hoje. Devolve true se rodou. */
  verificar(): boolean;
  parar(): void;
}

/**
 * Roda a verificação de vencimentos ao iniciar e uma vez por dia (confere a data a cada poucos minutos, então
 * também pega a virada da meia-noite e computador que ficou dormindo). Se falhar, tenta de novo na próxima
 * conferência. Não precisa de biblioteca de agendamento: a verificação é idempotente.
 */
export function iniciarAgendadorDeAvisos(
  servico: AvisosServico,
  opcoes: {
    relogio?: Relogio;
    intervaloMs?: number;
    aoRodar?(novos: number): void;
    aoFalhar?(erro: unknown): void;
  } = {},
): Agendador {
  const relogio = opcoes.relogio ?? relogioDoSistema;
  let ultimoDia = '';

  const verificar = (): boolean => {
    const hoje = hojeIso(relogio);
    if (hoje === ultimoDia) return false;
    try {
      const { novos } = servico.verificarVencimentos();
      ultimoDia = hoje;
      opcoes.aoRodar?.(novos);
      return true;
    } catch (erro) {
      opcoes.aoFalhar?.(erro);
      return false;
    }
  };

  verificar();
  const temporizador = setInterval(verificar, opcoes.intervaloMs ?? 10 * 60_000);
  temporizador.unref();
  return { verificar, parar: () => clearInterval(temporizador) };
}

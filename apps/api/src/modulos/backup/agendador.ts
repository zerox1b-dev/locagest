import type { BackupServico } from './servico';

export interface AgendadorDeBackup {
  /** Confere a agenda agora. Devolve true se gravou um backup. */
  verificar(): Promise<boolean>;
  parar(): void;
}

/**
 * Confere a agenda do backup automático a cada minuto (e logo depois de abrir, para recuperar um backup que ficou para trás porque o
 * computador estava desligado). Não usa biblioteca de agendamento: `verificarAgendamento` decide sozinho se está na hora, e é seguro chamar sempre.
 */
export function iniciarAgendadorDeBackup(
  servico: BackupServico,
  opcoes: {
    intervaloMs?: number;
    /** Espera antes da primeira conferência, para o sistema terminar de subir. */
    esperaInicialMs?: number;
    aoGravar?(): void;
    aoFalhar?(erro: unknown): void;
  } = {},
): AgendadorDeBackup {
  let rodando = false;

  const verificar = async (): Promise<boolean> => {
    if (rodando) return false;
    rodando = true;
    try {
      const gravou = await servico.verificarAgendamento();
      if (gravou) opcoes.aoGravar?.();
      return gravou;
    } catch (erro) {
      opcoes.aoFalhar?.(erro);
      return false;
    } finally {
      rodando = false;
    }
  };

  const primeira = setTimeout(() => void verificar(), opcoes.esperaInicialMs ?? 20_000);
  const temporizador = setInterval(() => void verificar(), opcoes.intervaloMs ?? 60_000);
  primeira.unref();
  temporizador.unref();
  return {
    verificar,
    parar: () => {
      clearTimeout(primeira);
      clearInterval(temporizador);
    },
  };
}

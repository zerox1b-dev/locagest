/**
 * Ponte com o aplicativo desktop (Electron). Só existe quando o sistema roda dentro do app instalado; no navegador
 * (versão web) `window.locagestDesktop` é indefinido e as telas que dependem dela se escondem.
 */
export interface InfoLicenca {
  ativado: boolean;
  nomeComputador?: string;
  /** Data da ativação (ISO 8601). */
  ativadoEm?: string;
  /** Chave de licença, ou null se não foi guardada neste computador (ativado em versão anterior). */
  chave?: string | null;
}

export interface PonteDesktop {
  licenca: {
    info(): Promise<InfoLicenca>;
    /** Libera a vaga no servidor de licenças; com sucesso, o app reinicia e pede a chave de novo. */
    desativar(): Promise<{ ok: true } | { erro: string }>;
  };
}

declare global {
  interface Window {
    locagestDesktop?: PonteDesktop;
  }
}

export const ponteDesktop = (): PonteDesktop | undefined => (typeof window === 'undefined' ? undefined : window.locagestDesktop);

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

export type SituacaoAtualizacao = 'indisponivel' | 'atualizado' | 'verificando' | 'disponivel' | 'baixando' | 'pronta' | 'erro';

export interface EstadoAtualizacao {
  estado: SituacaoAtualizacao;
  versaoAtual: string;
  versaoNova: string | null;
  /** Texto das novidades da versão nova (uma por linha). */
  novidades: string | null;
  /** 0 a 100, durante o download. */
  progresso: number;
  erro: string | null;
  /** Última verificação concluída (ISO 8601). */
  verificadoEm: string | null;
}

export interface PonteDesktop {
  janela: {
    aplicarTema(modo: 'claro' | 'escuro'): Promise<void>;
  };
  atualizacao: {
    estado(): Promise<EstadoAtualizacao | null>;
    verificar(): Promise<EstadoAtualizacao | null>;
    baixar(): Promise<EstadoAtualizacao | null>;
    /** Fecha o sistema, instala a versão baixada e abre de novo. */
    instalar(): Promise<boolean>;
    /** Avisa a cada mudança de estado; devolve a função que cancela. */
    aoMudar(funcao: (estado: EstadoAtualizacao) => void): () => void;
  };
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

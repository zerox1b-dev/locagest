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
  /** Este computador recebe versões beta (pré-lançamentos). */
  beta?: boolean;
  /** A versão oferecida é anterior à instalada: quem saiu do beta volta para a última versão final. */
  rebaixa?: boolean;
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

export interface InfoPastaDados {
  /** Pasta onde estão o banco e os arquivos. */
  pasta: string;
  /** Pasta que o aplicativo usa quando ninguém escolheu outra. */
  pastaPadrao: string;
  padrao: boolean;
  /** Caminho de rede (\\\\servidor\\pasta). */
  emRede: boolean;
}

/** O que há numa pasta escolhida para guardar os dados. */
export interface InspecaoDaPasta {
  pasta: string;
  gravavel: boolean;
  /** Já existe um banco do LocaGest nela. */
  temBanco: boolean;
  vazia: boolean;
  emRede: boolean;
}

export interface PonteDesktop {
  aplicativo: {
    /** Fecha e abre o LocaGest de novo (conclui uma restauração de backup). */
    reiniciar(): Promise<boolean>;
  };
  dados: {
    info(): Promise<InfoPastaDados | null>;
    /** Abre a janela do Windows para escolher a pasta; devolve o que há nela, ou null se a pessoa cancelar. */
    escolherPasta(): Promise<InspecaoDaPasta | null>;
    inspecionar(pasta: string): Promise<InspecaoDaPasta | null>;
    /** "copiar" leva os dados atuais para a pasta; "usar" passa a usar o banco que já está nela. Com sucesso, o app reinicia. */
    aplicar(pedido: { pasta: string; modo: 'copiar' | 'usar' }): Promise<{ ok: true } | { erro: string }>;
  };
  backup: {
    /** Abre a janela do Windows para escolher a pasta dos backups automáticos; devolve o caminho, ou null se a pessoa cancelar. */
    escolherPasta(): Promise<string | null>;
  };
  janela: {
    aplicarTema(modo: 'claro' | 'escuro'): Promise<void>;
    /** O Windows desta máquina tem o material Mica (fundo translúcido)? */
    material(): Promise<boolean>;
  };
  atualizacao: {
    /** Se este computador participa do beta, e se a versão instalada já é beta. */
    beta(): Promise<{ participa: boolean; instaladoBeta: boolean } | null>;
    definirBeta(participar: boolean): Promise<{ participa: boolean; instaladoBeta: boolean } | null>;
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

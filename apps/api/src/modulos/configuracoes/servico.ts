import { fundoEfetivoDoLogin, type Aparencia, type AparenciaPublica, type ConfiguracoesDto, type EstadoConfiguracaoInicial, type PadroesDto, type SalvarPadroesInput } from '@locagest/shared';
import type { Db } from '../../db/conexao';
import { ConfiguracoesRepositorio } from '../sistema/configuracoes';
import { relogioDoSistema, type Relogio } from '../sistema/relogio';

/** Configurações do administrador: padrões do sistema (orçamento, reserva, contrato, avisos, numeração) e aparência. */
export class ConfiguracoesServico {
  private readonly relogio: Relogio;

  constructor(
    private readonly db: Db,
    relogio?: Relogio,
  ) {
    this.relogio = relogio ?? relogioDoSistema;
  }

  private get repo() {
    return new ConfiguracoesRepositorio(this.db);
  }

  obter(): ConfiguracoesDto {
    const repo = this.repo;
    return { padroes: repo.padroes(), aparencia: repo.aparencia(), configuracaoInicial: repo.configuracaoInicial() };
  }

  /**
   * Só a aparência: é pública, a tela de login também usa a cor e a fonte escolhidas. Traz também qual imagem de fundo o login mostra
   * (a escolhida ou, no automático, a do ramo da empresa), sem revelar o CNAE.
   */
  aparencia(): AparenciaPublica {
    const repo = this.repo;
    const a = repo.aparencia();
    return { ...a, fundoLoginEfetivo: fundoEfetivoDoLogin(a.fundoLogin, repo.cnaeDivisaoDaEmpresa()) };
  }

  salvarPadroes(entrada: SalvarPadroesInput): PadroesDto {
    this.db.transaction((tx) => new ConfiguracoesRepositorio(tx).gravarPadroes(entrada, this.relogio().toISOString()));
    return this.repo.padroes();
  }

  /** O administrador concluiu ou dispensou o assistente de configuração inicial. */
  salvarConfiguracaoInicial(estado: Exclude<EstadoConfiguracaoInicial, 'pendente'>): EstadoConfiguracaoInicial {
    this.db.transaction((tx) => new ConfiguracoesRepositorio(tx).gravarConfiguracaoInicial(estado, this.relogio().toISOString()));
    return this.repo.configuracaoInicial();
  }

  salvarAparencia(entrada: Aparencia): Aparencia {
    this.db.transaction((tx) => new ConfiguracoesRepositorio(tx).gravarAparencia(entrada, this.relogio().toISOString()));
    return this.repo.aparencia();
  }
}

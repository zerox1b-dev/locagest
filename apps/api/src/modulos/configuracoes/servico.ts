import type { Aparencia, ConfiguracoesDto, PadroesDto, SalvarPadroesInput } from '@locagest/shared';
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
    return { padroes: repo.padroes(), aparencia: repo.aparencia() };
  }

  /** Só a aparência: é pública, a tela de login também usa a cor e a fonte escolhidas. */
  aparencia(): Aparencia {
    return this.repo.aparencia();
  }

  salvarPadroes(entrada: SalvarPadroesInput): PadroesDto {
    this.db.transaction((tx) => new ConfiguracoesRepositorio(tx).gravarPadroes(entrada, this.relogio().toISOString()));
    return this.repo.padroes();
  }

  salvarAparencia(entrada: Aparencia): Aparencia {
    this.db.transaction((tx) => new ConfiguracoesRepositorio(tx).gravarAparencia(entrada, this.relogio().toISOString()));
    return this.repo.aparencia();
  }
}

import { diferencaEmDias, faixaDeVencimento, type AvisoDto, type AvisosDto } from '@locagest/shared';
import type { Db } from '../../db/conexao';
import { naoEncontrado } from '../../erros';
import { ConfiguracoesRepositorio } from '../sistema/configuracoes';
import { hojeIso, relogioDoSistema, type Relogio } from '../sistema/relogio';
import { AvisosRepositorio } from './repositorio';

/**
 * Avisos de vencimento dos contratos ativos. Só aparecem dentro do sistema (sino e painel).
 * A verificação é idempotente: rodar duas vezes no mesmo dia, ou em duas instâncias, não duplica nada.
 */
export class AvisosServico {
  private readonly relogio: Relogio;

  constructor(
    private readonly db: Db,
    relogio?: Relogio,
  ) {
    this.relogio = relogio ?? relogioDoSistema;
  }

  private hoje = () => hojeIso(this.relogio);
  private agora = () => this.relogio().toISOString();

  /**
   * Para cada contrato ativo, vê quais marcos (30, 15, 7... dias antes e o dia do vencimento) já foram
   * alcançados e ainda não têm registro. Mostra só o mais urgente; os outros que ficaram para trás
   * (sistema desligado, contrato ativado em cima da hora) são apenas registrados, para não inundar de avisos.
   * Devolve quantos contratos ganharam um aviso novo.
   */
  verificarVencimentos(): { novos: number } {
    const hoje = this.hoje();
    const agora = this.agora();
    return this.db.transaction((tx) => {
      const repo = new AvisosRepositorio(tx);
      const marcos = new ConfiguracoesRepositorio(tx).marcosDeAviso();
      let novos = 0;
      for (const c of repo.contratosAtivos()) {
        const dias = diferencaEmDias(hoje, c.vencimentoEm);
        const registrados = repo.marcosRegistrados(c.id, c.vencimentoEm);
        const pendentes = marcos.filter((m) => dias <= m && !registrados.has(m));
        if (pendentes.length === 0) continue;
        const maisUrgente = Math.min(...pendentes);
        let criouVisivel = false;
        for (const m of pendentes) {
          const gravou = repo.registrar(c.id, m, c.vencimentoEm, m !== maisUrgente, agora);
          if (gravou && m === maisUrgente) criouVisivel = true;
        }
        if (criouVisivel) novos++;
      }
      return { novos };
    });
  }

  listar(limite: number): AvisosDto {
    const repo = new AvisosRepositorio(this.db);
    const hoje = this.hoje();
    const itens: AvisoDto[] = repo.listar(limite).map(({ aviso, contratoNumero, vencimentoEm, clienteId, clienteNome }) => {
      const diasRestantes = diferencaEmDias(hoje, vencimentoEm);
      return {
        id: aviso.id,
        contratoId: aviso.contratoId,
        contratoNumero,
        clienteId,
        clienteNome,
        marcoDias: aviso.marcoDias,
        vencimentoEm,
        diasRestantes,
        faixa: faixaDeVencimento(diasRestantes),
        lido: aviso.lidoEm !== null,
        criadoEm: aviso.criadoEm,
      };
    });
    return { naoLidos: repo.contarNaoLidos(), itens };
  }

  contarNaoLidos(): number {
    return new AvisosRepositorio(this.db).contarNaoLidos();
  }

  marcarLido(id: number, usuarioId: number): void {
    const repo = new AvisosRepositorio(this.db);
    if (!repo.existeVisivel(id)) throw naoEncontrado('Aviso');
    repo.marcarLido(id, usuarioId, this.agora());
  }

  marcarTodosLidos(usuarioId: number): number {
    return new AvisosRepositorio(this.db).marcarTodosLidos(usuarioId, this.agora());
  }
}

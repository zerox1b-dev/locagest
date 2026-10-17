import {
  DIAS_RESERVA_A_EXPIRAR,
  diferencaEmDias,
  interpretarLayoutInicio,
  LAYOUT_INICIO_PADRAO,
  somarDias,
  somarMeses,
  type InicioLayoutDto,
  type InicioResumoDto,
  type ItemLayoutInicio,
} from '@locagest/shared';
import type { Db } from '../../db/conexao';
import { DisponibilidadeServico, semContratos, type EstoqueEmContratos } from '../estoque/disponibilidade';
import { ProdutosRepositorio } from '../produtos/repositorio';
import { hojeIso, relogioDoSistema, type Relogio } from '../sistema/relogio';
import { InicioRepositorio } from './repositorio';

const CHAVE_PADRAO = 'inicio.layout.padrao';
const chaveDoUsuario = (usuarioId: number) => `inicio.layout.usuario.${usuarioId}`;

const MESES_DO_GRAFICO = 12;
const QUANTOS_ORCAMENTOS = 5;
const QUANTOS_EM_MANUTENCAO = 5;

function lerLayout(texto: string | undefined): ItemLayoutInicio[] | null {
  if (texto === undefined) return null;
  try {
    return interpretarLayoutInicio(JSON.parse(texto));
  } catch {
    return null;
  }
}

/** Dados da tela inicial e o arranjo dos blocos (por pessoa, com um padrão que o administrador define). */
export class InicioServico {
  private readonly relogio: Relogio;
  private readonly contratos: EstoqueEmContratos;

  constructor(
    private readonly db: Db,
    opcoes: { relogio?: Relogio; contratos?: EstoqueEmContratos } = {},
  ) {
    this.relogio = opcoes.relogio ?? relogioDoSistema;
    this.contratos = opcoes.contratos ?? semContratos;
  }

  private agora = () => this.relogio().toISOString();

  // ---- Arranjo ------------------------------------------------------------------------------

  obterLayout(usuarioId: number): InicioLayoutDto {
    const repo = new InicioRepositorio(this.db);
    const proprio = lerLayout(repo.lerConfig(chaveDoUsuario(usuarioId)));
    const doAdmin = lerLayout(repo.lerConfig(CHAVE_PADRAO));
    return {
      layout: proprio ?? doAdmin ?? LAYOUT_INICIO_PADRAO.map((i) => ({ ...i })),
      personalizado: proprio !== null,
      padraoDoAdministrador: doAdmin !== null,
    };
  }

  salvarLayout(usuarioId: number, layout: ItemLayoutInicio[]): InicioLayoutDto {
    new InicioRepositorio(this.db).gravarConfig(chaveDoUsuario(usuarioId), JSON.stringify(layout), this.agora());
    return this.obterLayout(usuarioId);
  }

  /** Volta ao padrão (o do administrador, se houver, ou o de instalação). */
  restaurarLayout(usuarioId: number): InicioLayoutDto {
    new InicioRepositorio(this.db).apagarConfig(chaveDoUsuario(usuarioId));
    return this.obterLayout(usuarioId);
  }

  salvarPadrao(usuarioId: number, layout: ItemLayoutInicio[]): InicioLayoutDto {
    new InicioRepositorio(this.db).gravarConfig(CHAVE_PADRAO, JSON.stringify(layout), this.agora());
    return this.obterLayout(usuarioId);
  }

  restaurarPadrao(usuarioId: number): InicioLayoutDto {
    new InicioRepositorio(this.db).apagarConfig(CHAVE_PADRAO);
    return this.obterLayout(usuarioId);
  }

  // ---- Dados dos blocos ---------------------------------------------------------------------

  resumo(): InicioResumoDto {
    const repo = new InicioRepositorio(this.db);
    const hoje = hojeIso(this.relogio);
    const mes = hoje.slice(0, 7);
    const mesAnterior = somarMeses(hoje, -1).slice(0, 7);

    return {
      mes: {
        referencia: mes,
        valorContratadoCentavos: repo.valorContratadoNoMes(mes),
        valorMesAnteriorCentavos: repo.valorContratadoNoMes(mesAnterior),
        orcamentosAprovados: repo.orcamentosAprovadosNoMes(mes),
        orcamentosAprovadosMesAnterior: repo.orcamentosAprovadosNoMes(mesAnterior),
        orcamentosEmAberto: repo.orcamentosEmAberto(),
        reservasAExpirar: repo.reservasAteData(hoje, somarDias(hoje, DIAS_RESERVA_A_EXPIRAR)),
      },
      contratosAtivosPorMes: this.contratosAtivosPorMes(repo, hoje),
      ...this.estoqueEManutencao(repo, hoje),
      orcamentosRecentes: repo.orcamentosRecentes(QUANTOS_ORCAMENTOS).map((o) => {
        const reservaAtiva = o.status === 'aprovado' && o.reservaLiberadaEm === null && o.reservaAprovacaoAte !== null && o.reservaAprovacaoAte >= hoje;
        return {
          id: o.id,
          numero: o.numero,
          clienteNome: o.clienteNome,
          totalCentavos: o.totalCentavos,
          status: o.status,
          reservaAteEm: reservaAtiva ? o.reservaAprovacaoAte : null,
          diasParaReserva: reservaAtiva ? diferencaEmDias(hoje, o.reservaAprovacaoAte!) : null,
        };
      }),
    };
  }

  /** Contratos ativos no fim de cada mês (no mês corrente, hoje). Ativo = ativado e ainda não encerrado nem cancelado. */
  private contratosAtivosPorMes(repo: InicioRepositorio, hoje: string): InicioResumoDto['contratosAtivosPorMes'] {
    const meses = Array.from({ length: MESES_DO_GRAFICO }, (_, i) => somarMeses(`${hoje.slice(0, 7)}-01`, i - (MESES_DO_GRAFICO - 1)).slice(0, 7));
    const periodos = repo.periodosAtivos(`${meses[0]}-01`);
    return meses.map((mes) => {
      const fim = mes === hoje.slice(0, 7) ? hoje : somarDias(somarMeses(`${mes}-01`, 1), -1);
      const total = periodos.filter((p) => p.ativadoEm.slice(0, 10) <= fim && (p.fimEm === null || p.fimEm.slice(0, 10) > fim)).length;
      return { mes, total };
    });
  }

  /** Situação do estoque hoje e o que está em manutenção. */
  private estoqueEManutencao(repo: InicioRepositorio, hoje: string): Pick<InicioResumoDto, 'estoque' | 'manutencao'> {
    const ids = repo.idsDeProdutosAtivos();
    const disponibilidade = new DisponibilidadeServico(this.db, this.contratos).consultar(ids, hoje, hoje, hoje);
    const produtosRepo = new ProdutosRepositorio(this.db);
    const reservas = repo.reservasAtivasPorProduto(hoje);
    const estoque = { disponivel: 0, locado: 0, reservado: 0, manutencao: 0 };
    for (const [id, d] of disponibilidade) {
      // O que está em contrato hoje já saiu do estoque; a reserva só pesa sobre o que ainda está livre hoje.
      const reservado = Math.min(reservas.get(id) ?? 0, d.disponivel);
      estoque.locado += d.emContratos;
      estoque.reservado += reservado;
      estoque.disponivel += d.disponivel - reservado;
    }
    for (const c of produtosRepo.contagemUnidades(ids).values()) estoque.manutencao += c.manutencao;

    const porQuantidade = repo.idsDeProdutosPorQuantidade(ids);
    const ajustes = produtosRepo.totaisAjustes(porQuantidade);
    const nomes = repo.nomesDeProdutos(porQuantidade);
    const emManutencaoPorQuantidade: InicioResumoDto['manutencao'] = [];
    for (const id of porQuantidade) {
      const n = ajustes.get(id)?.manutencaoAberta ?? 0;
      if (n <= 0) continue;
      estoque.manutencao += n;
      const p = nomes.get(id);
      if (p) emManutencaoPorQuantidade.push({ codigo: p.prefixo, nome: p.nome, detalhe: `${n} em manutenção` });
    }

    const unidades = repo.unidadesEmManutencao(QUANTOS_EM_MANUTENCAO).map((u) => ({ codigo: u.codigo, nome: u.nome, detalhe: u.observacoes }));
    return { estoque, manutencao: [...unidades, ...emManutencaoPorQuantidade].slice(0, QUANTOS_EM_MANUTENCAO) };
  }
}

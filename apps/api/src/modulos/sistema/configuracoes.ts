import {
  AGENDAMENTO_BACKUP_PADRAO,
  APARENCIA_PADRAO,
  CHAVES_FONTE,
  ESCOLHAS_DE_FUNDO_LOGIN,
  CHAVES_RAIO,
  interpretarMarcos,
  MARCOS_PADRAO,
  PADROES_DE_INSTALACAO,
  problemaDaCor,
  FREQUENCIAS_BACKUP,
  type AgendamentoBackup,
  type Aparencia,
  type EstadoConfiguracaoInicial,
  type PadroesDto,
} from '@locagest/shared';
import { eq } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import { configuracoes, empresa } from '../../db/schema';

/** Padrões de instalação dos valores numéricos. O cliente edita em Configurações; sem valor gravado, valem estes. */
export const PADROES_CONFIG = {
  /** Dias de validade do orçamento, contados da data em que é criado. */
  'orcamento.validade_dias': PADROES_DE_INSTALACAO.validadeOrcamentoDias,
  /** Dias corridos que a aprovação do orçamento segura o estoque. */
  'reserva.dias_apos_aprovar': PADROES_DE_INSTALACAO.reservaDiasAposAprovar,
  /** Condições sugeridas no contrato, em pontos-base (50% = 5000). Provisórias; o cliente define as finais. */
  'contrato.multa_percentual_bp': PADROES_DE_INSTALACAO.multaPercentualBp,
  'contrato.juros_mora_bp': PADROES_DE_INSTALACAO.jurosMoraBp,
  'contrato.caucao_percentual_bp': PADROES_DE_INSTALACAO.caucaoPercentualBp,
} as const;

export type ChaveConfig = keyof typeof PADROES_CONFIG;

/** Chaves em texto: marcos de aviso ("30,15,7,5,3,2,1,0"), prefixos de numeração e aparência. */
const CHAVES_TEXTO = {
  marcos: 'avisos.marcos_dias',
  prefixoOrcamento: 'numeracao.prefixo_orcamento',
  prefixoContrato: 'numeracao.prefixo_contrato',
  cor: 'aparencia.cor_destaque',
  fonte: 'aparencia.fonte',
  arredondamento: 'aparencia.arredondamento',
  fundoLogin: 'aparencia.fundo_login',
  configuracaoInicial: 'configuracao_inicial.estado',
} as const;

const PREFIXO_VALIDO = /^[A-Z][A-Z0-9]{1,5}$/;

export class ConfiguracoesRepositorio {
  constructor(private readonly db: Executor) {}

  private ler(chave: string): string | undefined {
    return this.db.select().from(configuracoes).where(eq(configuracoes.chave, chave)).get()?.valor;
  }

  numero(chave: ChaveConfig): number {
    const bruto = this.ler(chave);
    const valor = bruto === undefined ? NaN : Number(bruto);
    return Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : PADROES_CONFIG[chave];
  }

  /** Como `numero`, mas aceita 0 (por exemplo, "sem caução por padrão"). */
  numeroOuZero(chave: ChaveConfig): number {
    const bruto = this.ler(chave);
    const valor = bruto === undefined ? NaN : Number(bruto);
    return Number.isFinite(valor) && valor >= 0 ? Math.floor(valor) : PADROES_CONFIG[chave];
  }

  /** Dias antes do vencimento em que o sistema avisa (0 = no dia), do maior para o menor. Valor ilegível volta ao padrão. */
  marcosDeAviso(): number[] {
    const bruto = this.ler(CHAVES_TEXTO.marcos);
    return (bruto === undefined ? null : interpretarMarcos(bruto)) ?? [...MARCOS_PADRAO];
  }

  prefixoDeOrcamento(): string {
    const v = this.ler(CHAVES_TEXTO.prefixoOrcamento);
    return v !== undefined && PREFIXO_VALIDO.test(v) ? v : PADROES_DE_INSTALACAO.prefixoOrcamento;
  }

  prefixoDeContrato(): string {
    const v = this.ler(CHAVES_TEXTO.prefixoContrato);
    return v !== undefined && PREFIXO_VALIDO.test(v) ? v : PADROES_DE_INSTALACAO.prefixoContrato;
  }

  /** Cor, fonte e arredondamento escolhidos; cada valor ilegível ou inválido volta ao padrão sozinho. */
  aparencia(): Aparencia {
    const cor = this.ler(CHAVES_TEXTO.cor);
    const fonte = this.ler(CHAVES_TEXTO.fonte);
    const raio = this.ler(CHAVES_TEXTO.arredondamento);
    const fundo = this.ler(CHAVES_TEXTO.fundoLogin);
    return {
      corDestaque: cor !== undefined && problemaDaCor(cor) === null ? cor.toUpperCase() : APARENCIA_PADRAO.corDestaque,
      fonte: (CHAVES_FONTE as readonly string[]).includes(fonte ?? '') ? (fonte as Aparencia['fonte']) : APARENCIA_PADRAO.fonte,
      arredondamento: (CHAVES_RAIO as readonly string[]).includes(raio ?? '') ? (raio as Aparencia['arredondamento']) : APARENCIA_PADRAO.arredondamento,
      fundoLogin: (ESCOLHAS_DE_FUNDO_LOGIN as readonly string[]).includes(fundo ?? '') ? (fundo as Aparencia['fundoLogin']) : APARENCIA_PADRAO.fundoLogin,
    };
  }

  /** Divisão do CNAE principal da empresa (guardada quando o CNPJ é consultado), ou null. */
  cnaeDivisaoDaEmpresa(): string | null {
    return this.db.select({ d: empresa.cnaeDivisao }).from(empresa).where(eq(empresa.id, 1)).get()?.d ?? null;
  }

  /** Todos os padrões editáveis, já com o padrão de instalação onde nada foi gravado. */
  padroes(): PadroesDto {
    return {
      validadeOrcamentoDias: this.numero('orcamento.validade_dias'),
      reservaDiasAposAprovar: this.numero('reserva.dias_apos_aprovar'),
      multaPercentualBp: this.numeroOuZero('contrato.multa_percentual_bp'),
      jurosMoraBp: this.numeroOuZero('contrato.juros_mora_bp'),
      caucaoPercentualBp: this.numeroOuZero('contrato.caucao_percentual_bp'),
      marcosAviso: this.marcosDeAviso(),
      prefixoOrcamento: this.prefixoDeOrcamento(),
      prefixoContrato: this.prefixoDeContrato(),
    };
  }

  /** Agenda do backup automático; cada valor ilegível volta ao padrão sozinho. */
  agendamentoDeBackup(): AgendamentoBackup {
    const p = AGENDAMENTO_BACKUP_PADRAO;
    const frequencia = this.ler('backup.frequencia');
    const hora = this.ler('backup.hora');
    const brutoDias = this.ler('backup.dias_semana');
    const dias = (brutoDias ?? '')
      .split(',')
      .map((d) => Number(d))
      .filter((d, i, todos) => Number.isInteger(d) && d >= 0 && d <= 6 && todos.indexOf(d) === i);
    const diaMes = Number(this.ler('backup.dia_mes'));
    const manter = Number(this.ler('backup.manter'));
    return {
      pasta: this.ler('backup.pasta') || null,
      frequencia: (FREQUENCIAS_BACKUP as readonly string[]).includes(frequencia ?? '') ? (frequencia as AgendamentoBackup['frequencia']) : p.frequencia,
      hora: hora !== undefined && /^([01]\d|2[0-3]):[0-5]\d$/.test(hora) ? hora : p.hora,
      diasSemana: brutoDias === undefined ? [...p.diasSemana] : dias.sort((a, b) => a - b),
      diaMes: Number.isInteger(diaMes) && diaMes >= 1 && diaMes <= 31 ? diaMes : p.diaMes,
      manter: Number.isInteger(manter) && manter >= 1 && manter <= 100 ? manter : p.manter,
    };
  }

  gravarAgendamentoDeBackup(a: AgendamentoBackup, agora: string): void {
    this.gravar('backup.pasta', a.pasta ?? '', agora);
    this.gravar('backup.frequencia', a.frequencia, agora);
    this.gravar('backup.hora', a.hora, agora);
    this.gravar('backup.dias_semana', a.diasSemana.join(','), agora);
    this.gravar('backup.dia_mes', String(a.diaMes), agora);
    this.gravar('backup.manter', String(a.manter), agora);
    // A agenda só vale a partir de agora: ligar o backup depois do horário de hoje não dispara o de ontem.
    this.gravar('backup.configurado_em', agora, agora);
  }

  /** Quando a agenda foi salva pela última vez (ISO); sem valor, o começo dos tempos. */
  backupConfiguradoEm(): string {
    return this.ler('backup.configurado_em') ?? new Date(0).toISOString();
  }

  /** Resultado de uma tentativa de backup automático. O horário do último sucesso só muda quando deu certo. */
  registrarTentativaDeBackup(r: { agora: string; ok: boolean; erro?: string; arquivo?: string }): void {
    this.gravar('backup.tentativa_em', r.agora, r.agora);
    this.gravar('backup.ultimo_resultado', r.ok ? 'ok' : 'erro', r.agora);
    this.gravar('backup.ultimo_erro', r.ok ? '' : (r.erro ?? 'Erro desconhecido.'), r.agora);
    if (r.ok) {
      this.gravar('backup.ultimo_em', r.agora, r.agora);
      this.gravar('backup.ultimo_arquivo', r.arquivo ?? '', r.agora);
    }
  }

  situacaoDoBackup(): { ultimoEm: string | null; tentativaEm: string | null; resultado: 'ok' | 'erro' | null; erro: string | null; arquivo: string | null } {
    const resultado = this.ler('backup.ultimo_resultado');
    return {
      ultimoEm: this.ler('backup.ultimo_em') ?? null,
      tentativaEm: this.ler('backup.tentativa_em') ?? null,
      resultado: resultado === 'ok' || resultado === 'erro' ? resultado : null,
      erro: this.ler('backup.ultimo_erro') || null,
      arquivo: this.ler('backup.ultimo_arquivo') || null,
    };
  }

  /** Estado do assistente de configuração inicial; sem valor gravado (instalação anterior ao assistente) vale `concluida`. */
  configuracaoInicial(): EstadoConfiguracaoInicial {
    const v = this.ler(CHAVES_TEXTO.configuracaoInicial);
    return v === 'pendente' || v === 'dispensada' || v === 'concluida' ? v : 'concluida';
  }

  gravarConfiguracaoInicial(estado: EstadoConfiguracaoInicial, agora: string): void {
    this.gravar(CHAVES_TEXTO.configuracaoInicial, estado, agora);
  }

  private gravar(chave: string, valor: string, agora: string): void {
    this.db
      .insert(configuracoes)
      .values({ chave, valor, atualizadoEm: agora })
      .onConflictDoUpdate({ target: configuracoes.chave, set: { valor, atualizadoEm: agora } })
      .run();
  }

  gravarPadroes(p: PadroesDto, agora: string): void {
    this.gravar('orcamento.validade_dias', String(p.validadeOrcamentoDias), agora);
    this.gravar('reserva.dias_apos_aprovar', String(p.reservaDiasAposAprovar), agora);
    this.gravar('contrato.multa_percentual_bp', String(p.multaPercentualBp), agora);
    this.gravar('contrato.juros_mora_bp', String(p.jurosMoraBp), agora);
    this.gravar('contrato.caucao_percentual_bp', String(p.caucaoPercentualBp), agora);
    this.gravar(CHAVES_TEXTO.marcos, p.marcosAviso.join(','), agora);
    this.gravar(CHAVES_TEXTO.prefixoOrcamento, p.prefixoOrcamento, agora);
    this.gravar(CHAVES_TEXTO.prefixoContrato, p.prefixoContrato, agora);
  }

  gravarAparencia(a: Aparencia, agora: string): void {
    this.gravar(CHAVES_TEXTO.cor, a.corDestaque, agora);
    this.gravar(CHAVES_TEXTO.fonte, a.fonte, agora);
    this.gravar(CHAVES_TEXTO.arredondamento, a.arredondamento, agora);
    this.gravar(CHAVES_TEXTO.fundoLogin, a.fundoLogin, agora);
  }
}

import {
  bpParaCampo,
  faixaDeVencimento,
  percentualParaBp,
  textoDoPrazo,
  type CondicoesContrato,
  type ContratoDto,
  type ContratoResumoDto,
  type MultaTipo,
} from '@locagest/shared';

/** Condições como a tela as edita: percentuais em texto ("1,5") e valores em centavos. */
export interface CondicoesForm {
  /** "nenhuma" ou uma hora cheia ("09:00"). */
  retiradaHora: string;
  multaTipo: MultaTipo | 'nenhuma';
  multaPercentual: string;
  multaValor: number | null;
  juros: string;
  caucao: number | null;
  caucaoCondicoes: string;
  condicoesExtras: string;
  observacoes: string;
}

export function condicoesParaForm(c: CondicoesContrato): CondicoesForm {
  return {
    retiradaHora: c.retiradaHora ?? 'nenhuma',
    multaTipo: c.multaTipo ?? 'nenhuma',
    multaPercentual: c.multaTipo === 'percentual' && c.multaValor ? bpParaCampo(c.multaValor) : '',
    multaValor: c.multaTipo === 'valor' ? c.multaValor : null,
    juros: c.jurosMoraBp ? bpParaCampo(c.jurosMoraBp) : '',
    caucao: c.caucaoCentavos,
    caucaoCondicoes: c.caucaoCondicoes ?? '',
    condicoesExtras: c.condicoesExtras ?? '',
    observacoes: c.observacoes ?? '',
  };
}

/** O que a API recebe, ou os erros por campo quando um percentual está ilegível. */
export function formParaCondicoes(f: CondicoesForm): { condicoes: CondicoesContrato; erros: Record<string, string> } {
  const erros: Record<string, string> = {};

  let multaValor: number | null = null;
  if (f.multaTipo === 'percentual') {
    multaValor = percentualParaBp(f.multaPercentual);
    if (multaValor === null) erros.multaValor = 'Informe o percentual da multa, por exemplo 50 ou 2,5.';
  } else if (f.multaTipo === 'valor') {
    multaValor = f.multaValor;
  }

  let jurosMoraBp: number | null = null;
  if (f.juros.trim() !== '') {
    jurosMoraBp = percentualParaBp(f.juros);
    if (jurosMoraBp === null) erros.jurosMoraBp = 'Informe o percentual ao mês, por exemplo 2 ou 1,5.';
  }

  return {
    erros,
    condicoes: {
      retiradaHora: f.retiradaHora === 'nenhuma' ? null : f.retiradaHora,
      multaTipo: f.multaTipo === 'nenhuma' ? null : f.multaTipo,
      multaValor,
      jurosMoraBp,
      caucaoCentavos: f.caucao,
      caucaoCondicoes: f.caucaoCondicoes.trim() || null,
      condicoesExtras: f.condicoesExtras.trim() || null,
      observacoes: f.observacoes.trim() || null,
    },
  };
}

export type TomDoPrazo = 'normal' | 'aviso' | 'perigo';

/** Texto e cor do prazo de um contrato ativo ("vence em 3 dias", "vencido há 2 dias"); nulo nos demais. */
export function prazoDoContrato(c: Pick<ContratoResumoDto, 'status' | 'diasParaVencer'>): { texto: string; tom: TomDoPrazo } | null {
  if (c.status !== 'ativo' || c.diasParaVencer === null) return null;
  const faixa = faixaDeVencimento(c.diasParaVencer);
  return { texto: textoDoPrazo(c.diasParaVencer), tom: faixa === 'vencido' || faixa === 'hoje' ? 'perigo' : faixa === 'urgente' ? 'aviso' : 'normal' };
}

export const PASSOS_DO_CONTRATO = [
  { numero: 1, rotulo: 'Dados e equipamentos' },
  { numero: 2, rotulo: 'Modelo' },
  { numero: 3, rotulo: 'Condições' },
  { numero: 4, rotulo: 'Cliente e testemunhas' },
  { numero: 5, rotulo: 'Revisão e PDF' },
] as const;

/** Em que passo do assistente retomar um rascunho: o primeiro que ainda não foi feito. */
export function proximoPasso(c: Pick<ContratoDto, 'itens' | 'modelo' | 'condicoesDefinidas' | 'testemunhasDefinidas'>): number {
  if (c.itens.length === 0) return 1;
  if (c.modelo === null) return 2;
  if (!c.condicoesDefinidas) return 3;
  if (!c.testemunhasDefinidas) return 4;
  return 5;
}

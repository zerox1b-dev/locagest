import { describe, expect, it } from 'vitest';
import { condicoesParaForm, formParaCondicoes, prazoDoContrato, type CondicoesForm } from './contrato';

const vazio: CondicoesForm = {
  retiradaHora: 'nenhuma',
  multaTipo: 'nenhuma',
  multaPercentual: '',
  multaValor: null,
  juros: '',
  caucao: null,
  caucaoCondicoes: '',
  condicoesExtras: '',
  observacoes: '',
};

describe('condições do contrato na tela', () => {
  it('converte as condições da API para o formulário e de volta, sem perder nada', () => {
    const api = { retiradaHora: '09:00', multaTipo: 'percentual' as const, multaValor: 250, jurosMoraBp: 150, caucaoCentavos: 144_000, caucaoCondicoes: 'em 5 dias', condicoesExtras: 'x', observacoes: 'y' };
    const form = condicoesParaForm(api);
    expect(form).toMatchObject({ retiradaHora: '09:00', multaTipo: 'percentual', multaPercentual: '2,5', juros: '1,5', caucao: 144_000 });
    expect(formParaCondicoes(form)).toEqual({ erros: {}, condicoes: api });
  });

  it('multa em reais usa o valor em centavos', () => {
    const form = condicoesParaForm({ retiradaHora: null, multaTipo: 'valor', multaValor: 50_000, jurosMoraBp: null, caucaoCentavos: null, caucaoCondicoes: null, condicoesExtras: null, observacoes: null });
    expect(form).toMatchObject({ multaTipo: 'valor', multaValor: 50_000, multaPercentual: '' });
    expect(formParaCondicoes(form).condicoes).toMatchObject({ multaTipo: 'valor', multaValor: 50_000 });
  });

  it('sem multa, sem juros e textos em branco viram nulo', () => {
    expect(formParaCondicoes({ ...vazio, caucaoCondicoes: '  ', observacoes: '\n' })).toEqual({
      erros: {},
      condicoes: { retiradaHora: null, multaTipo: null, multaValor: null, jurosMoraBp: null, caucaoCentavos: null, caucaoCondicoes: null, condicoesExtras: null, observacoes: null },
    });
  });

  it('aponta percentual ilegível', () => {
    const r = formParaCondicoes({ ...vazio, multaTipo: 'percentual', multaPercentual: 'abc', juros: '1,234' });
    expect(Object.keys(r.erros).sort()).toEqual(['jurosMoraBp', 'multaValor']);
  });
});

describe('prazoDoContrato', () => {
  const base = { status: 'ativo' as const };
  it('só existe para contrato ativo', () => {
    expect(prazoDoContrato({ status: 'gerado', diasParaVencer: null })).toBeNull();
    expect(prazoDoContrato({ status: 'encerrado', diasParaVencer: null })).toBeNull();
  });

  it('muda o tom conforme chega o vencimento', () => {
    expect(prazoDoContrato({ ...base, diasParaVencer: 30 })).toEqual({ texto: 'Vence em 30 dias', tom: 'normal' });
    expect(prazoDoContrato({ ...base, diasParaVencer: 7 })).toEqual({ texto: 'Vence em 7 dias', tom: 'aviso' });
    expect(prazoDoContrato({ ...base, diasParaVencer: 1 })).toEqual({ texto: 'Vence em 1 dia', tom: 'aviso' });
    expect(prazoDoContrato({ ...base, diasParaVencer: 0 })).toEqual({ texto: 'Vence hoje', tom: 'perigo' });
    expect(prazoDoContrato({ status: 'ativo', diasParaVencer: -3 })).toEqual({ texto: 'Vencido há 3 dias', tom: 'perigo' });
  });
});

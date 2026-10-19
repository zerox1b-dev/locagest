import { describe, expect, it } from 'vitest';
import {
  bpParaCampo,
  condicoesContratoSchema,
  condicoesPadrao,
  descreverCaucao,
  descreverJuros,
  descreverMulta,
  encerrarContratoSchema,
  formatarPercentualBp,
  percentualDoValor,
  percentualParaBp,
  salvarContratoSchema,
} from './contratos';

describe('percentuais em pontos-base', () => {
  it.each([
    [5000, '50%', '50'],
    [200, '2%', '2'],
    [150, '1,5%', '1,5'],
    [25, '0,25%', '0,25'],
    [0, '0%', '0'],
  ])('%i -> %s', (bp, texto, campo) => {
    expect(formatarPercentualBp(bp)).toBe(texto);
    expect(bpParaCampo(bp)).toBe(campo);
  });

  it('lê o que a pessoa digitou', () => {
    expect(percentualParaBp('50')).toBe(5000);
    expect(percentualParaBp('1,5')).toBe(150);
    expect(percentualParaBp('1.5')).toBe(150);
    expect(percentualParaBp('0,25%')).toBe(25);
    expect(percentualParaBp(' 2 % ')).toBe(200);
  });

  it('recusa texto inválido', () => {
    for (const ruim of ['', 'abc', '-5', '1,234', '1,5,2', '10 20']) expect(percentualParaBp(ruim)).toBeNull();
  });

  it('calcula a parte de um valor em centavos', () => {
    expect(percentualDoValor(480_000, 3000)).toBe(144_000);
    expect(percentualDoValor(10_001, 5000)).toBe(5001);
    expect(percentualDoValor(0, 3000)).toBe(0);
  });
});

describe('textos das condições', () => {
  it('descreve a multa por percentual ou valor', () => {
    expect(descreverMulta('percentual', 5000)).toBe('50% do valor do contrato');
    expect(descreverMulta('valor', 50_000)).toBe('R$ 500,00 (quinhentos reais)');
    expect(descreverMulta(null, 5000)).toBeNull();
    expect(descreverMulta('percentual', 0)).toBeNull();
    expect(descreverMulta('percentual', null)).toBeNull();
  });

  it('descreve juros e caução, e deixa vazio o que não existe', () => {
    expect(descreverJuros(200)).toBe('2% ao mês');
    expect(descreverJuros(150)).toBe('1,5% ao mês');
    expect(descreverJuros(0)).toBeNull();
    expect(descreverCaucao(144_000)).toBe('R$ 1.440,00 (mil quatrocentos e quarenta reais)');
    expect(descreverCaucao(null)).toBeNull();
  });
});

describe('condicoesPadrao', () => {
  it('aplica os padrões de instalação sobre o total do contrato', () => {
    const c = condicoesPadrao({ multaPercentualBp: 5000, jurosMoraBp: 200, caucaoPercentualBp: 3000 }, 480_000);
    expect(c).toMatchObject({ multaTipo: 'percentual', multaValor: 5000, jurosMoraBp: 200, caucaoCentavos: 144_000 });
  });

  it('padrão zerado vira condição ausente', () => {
    const c = condicoesPadrao({ multaPercentualBp: 0, jurosMoraBp: 0, caucaoPercentualBp: 0 }, 480_000);
    expect(c).toMatchObject({ multaTipo: null, multaValor: null, jurosMoraBp: null, caucaoCentavos: null });
  });
});

describe('condicoesContratoSchema', () => {
  it('normaliza campos vazios para nulo', () => {
    expect(condicoesContratoSchema.parse({})).toEqual({
      retiradaHora: null,
      multaTipo: null,
      multaValor: null,
      jurosMoraBp: null,
      caucaoCentavos: null,
      caucaoCondicoes: null,
      condicoesExtras: null,
      observacoes: null,
    });
  });

  it('a multa precisa de tipo e valor juntos', () => {
    expect(condicoesContratoSchema.safeParse({ multaTipo: 'percentual' }).success).toBe(false);
    expect(condicoesContratoSchema.safeParse({ multaValor: 5000 }).success).toBe(false);
    expect(condicoesContratoSchema.safeParse({ multaTipo: 'percentual', multaValor: 5000 }).success).toBe(true);
    expect(condicoesContratoSchema.safeParse({ multaTipo: 'percentual', multaValor: 200_000 }).success).toBe(false);
  });

  it('limita os juros a 100% ao mês', () => {
    expect(condicoesContratoSchema.safeParse({ jurosMoraBp: 10_000 }).success).toBe(true);
    expect(condicoesContratoSchema.safeParse({ jurosMoraBp: 10_001 }).success).toBe(false);
  });
});

describe('salvarContratoSchema', () => {
  const base = {
    clienteId: 1,
    inicioEm: '2026-11-01',
    vencimentoEm: '2026-11-16',
    itens: [{ produtoId: 1, quantidade: 2, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 1000 }] }],
  };

  it('aceita um contrato direto e preenche os padrões', () => {
    const r = salvarContratoSchema.parse(base);
    expect(r).toMatchObject({ orcamentoId: null, descontoCentavos: 0 });
    expect(r.itens[0]!.unidadeIds).toEqual([]);
  });

  it('aceita o mesmo dia, recusa o fim antes do início e produtos repetidos', () => {
    expect(salvarContratoSchema.safeParse({ ...base, vencimentoEm: base.inicioEm }).success).toBe(true);
    expect(salvarContratoSchema.safeParse({ ...base, vencimentoEm: '2026-10-01' }).success).toBe(false);
    expect(salvarContratoSchema.safeParse({ ...base, itens: [base.itens[0], base.itens[0]] }).success).toBe(false);
  });

  it('não aceita unidade repetida no mesmo item', () => {
    const r = salvarContratoSchema.safeParse({ ...base, itens: [{ ...base.itens[0], unidadeIds: [3, 3] }] });
    expect(r.success).toBe(false);
  });
});

describe('encerrarContratoSchema', () => {
  it('aceita encerrar sem nada com problema', () => {
    expect(encerrarContratoSchema.parse({})).toEqual({ itens: [] });
  });

  it('só aceita manutenção ou baixa como destino', () => {
    const ok = encerrarContratoSchema.safeParse({ itens: [{ itemId: 1, unidades: [{ unidadeId: 2, destino: 'baixa' }] }] });
    expect(ok.success).toBe(true);
    const ruim = encerrarContratoSchema.safeParse({ itens: [{ itemId: 1, unidades: [{ unidadeId: 2, destino: 'ativo' }] }] });
    expect(ruim.success).toBe(false);
  });
});

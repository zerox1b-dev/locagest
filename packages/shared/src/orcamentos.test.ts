import { describe, expect, it } from 'vitest';
import { salvarOrcamentoSchema, subtotalDoItem, totaisDoOrcamento, totalDoItem } from './orcamentos';

const item = (extra = {}) => ({
  quantidade: 2,
  descontoCentavos: 0,
  periodos: [
    { periodo: 'mensal' as const, quantidade: 1, valorUnitarioCentavos: 300_000 },
    { periodo: 'semanal' as const, quantidade: 2, valorUnitarioCentavos: 80_000 },
    { periodo: 'diaria' as const, quantidade: 1, valorUnitarioCentavos: 15_000 },
  ],
  ...extra,
});

describe('totais', () => {
  it('item = quantidade × soma(períodos × valor) − desconto', () => {
    // 1 mês + 2 semanas + 1 dia = 300000 + 160000 + 15000 = 475000 por unidade; × 2
    expect(subtotalDoItem(item())).toBe(950_000);
    expect(totalDoItem(item({ descontoCentavos: 50_000 }))).toBe(900_000);
  });

  it('orçamento = soma dos itens − desconto do orçamento, em centavos inteiros', () => {
    const t = totaisDoOrcamento([item(), item({ quantidade: 1, descontoCentavos: 5 })], 1_000);
    expect(t).toEqual({ subtotalCentavos: 950_000 + 474_995, descontoCentavos: 1_000, entregaCentavos: 0, totalCentavos: 950_000 + 474_995 - 1_000 });
    expect(Number.isInteger(t.totalCentavos)).toBe(true);
  });

  it('o deslocamento de entrega e retirada soma ao total depois do desconto', () => {
    const t = totaisDoOrcamento([item()], 1_000, 25_000);
    expect(t).toMatchObject({ subtotalCentavos: 950_000, descontoCentavos: 1_000, entregaCentavos: 25_000, totalCentavos: 950_000 - 1_000 + 25_000 });
  });

  it('sem itens o total é zero', () => {
    expect(totaisDoOrcamento([], 0)).toEqual({ subtotalCentavos: 0, descontoCentavos: 0, entregaCentavos: 0, totalCentavos: 0 });
  });
});

describe('salvarOrcamentoSchema', () => {
  const base = {
    clienteId: 1,
    validadeAte: '2026-10-20',
    inicioPrevisto: '2026-11-01',
    fimPrevisto: '2026-11-16',
    itens: [{ produtoId: 1, quantidade: 2, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 15_000 }] }],
  };

  it('aceita e completa os padrões', () => {
    const r = salvarOrcamentoSchema.parse(base);
    expect(r.descontoCentavos).toBe(0);
    expect(r.observacoes).toBeNull();
    expect(r.itens[0]!.descontoCentavos).toBe(0);
  });

  it('aceita o mesmo dia (1 diária), recusa data final antes da inicial e exige datas reais', () => {
    expect(salvarOrcamentoSchema.safeParse({ ...base, fimPrevisto: base.inicioPrevisto }).success).toBe(true);
    expect(salvarOrcamentoSchema.safeParse({ ...base, fimPrevisto: '2026-10-01' }).success).toBe(false);
    expect(salvarOrcamentoSchema.safeParse({ ...base, inicioPrevisto: '2026-02-30' }).success).toBe(false);
  });

  it('não repete produto nem período no mesmo item', () => {
    expect(salvarOrcamentoSchema.safeParse({ ...base, itens: [base.itens[0], base.itens[0]] }).success).toBe(false);
    const repetido = { ...base.itens[0]!, periodos: [base.itens[0]!.periodos[0], base.itens[0]!.periodos[0]] };
    expect(salvarOrcamentoSchema.safeParse({ ...base, itens: [repetido] }).success).toBe(false);
  });

  it('recusa valores negativos e quantidade zero', () => {
    const ruim = { ...base.itens[0]!, quantidade: 0 };
    expect(salvarOrcamentoSchema.safeParse({ ...base, itens: [ruim] }).success).toBe(false);
    expect(salvarOrcamentoSchema.safeParse({ ...base, descontoCentavos: -1 }).success).toBe(false);
  });
});

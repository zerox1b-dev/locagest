import { describe, expect, it } from 'vitest';
import { montarHtmlOrcamento, type DadosOrcamentoPdf } from './orcamento-html';

function dados(extra: Partial<DadosOrcamentoPdf> = {}): DadosOrcamentoPdf {
  return {
    numero: 'ORC-2026-0001',
    versao: 1,
    geradoEm: new Date('2026-10-20T12:00:00'),
    validadeAte: '2026-10-27',
    inicioPrevisto: '2026-11-01',
    fimPrevisto: '2026-11-03',
    meiaDiariaDe: null,
    meiaDiariaAte: null,
    observacoes: null,
    itens: [],
    subtotalCentavos: 0,
    descontoCentavos: 0,
    totalCentavos: 0,
    cliente: { tipo: 'PF', documento: '52998224725', nome: 'Maria <Teste>', nomeFantasia: null, telefone: null, email: null, endereco: '' },
    empresa: {
      razaoSocial: 'Locadora Exemplo Ltda',
      cnpj: '11.222.333/0001-81',
      endereco: '',
      telefone: '',
      email: '',
      rodape: '',
      logotipo: null,
      logotipoMarcaDagua: false,
    },
    ...extra,
  };
}

describe('montarHtmlOrcamento: assinaturas', () => {
  it('traz a linha da empresa e a do cliente, com local e data', () => {
    const html = montarHtmlOrcamento(dados());
    expect(html).toContain('class="assinaturas"');
    expect(html).toContain('LOCADORA');
    expect(html).toContain('Locadora Exemplo Ltda');
    expect(html).toContain('CNPJ 11.222.333/0001-81');
    expect(html).toContain('CLIENTE');
    expect(html).toContain('CPF 529.982.247-25');
    expect(html).toContain('Local e data:');
  });

  it('escapa o nome do cliente e usa CNPJ para pessoa jurídica', () => {
    const html = montarHtmlOrcamento(dados({ cliente: { ...dados().cliente, tipo: 'PJ', documento: '11222333000181' } }));
    expect(html).not.toContain('Maria <Teste>');
    expect(html).toContain('Maria &lt;Teste&gt;');
    expect(html).toContain('CNPJ 11.222.333/0001-81');
  });

  it('sem dados da empresa, a linha da empresa fica só com o papel', () => {
    const html = montarHtmlOrcamento(dados({ empresa: null }));
    expect(html).toContain('LOCADORA');
  });
});

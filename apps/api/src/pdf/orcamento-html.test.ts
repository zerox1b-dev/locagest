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
    entregaCentavos: 0,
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

describe('montarHtmlOrcamento: marca em coluna', () => {
  const item = (produtoMarca: string | null) => ({
    id: 1,
    produtoId: 1,
    produtoNome: 'Furadeira',
    produtoMarca,
    produtoPrefixo: 'FUR',
    controle: 'quantidade' as const,
    quantidade: 1,
    descontoCentavos: 0,
    periodos: [],
    subtotalCentavos: 0,
    totalCentavos: 0,
  });

  it('põe a marca numa coluna e deixa o nome limpo', () => {
    const html = montarHtmlOrcamento(dados({ itens: [item('Makita')] }));
    expect(html).toContain('<th>Marca</th>');
    expect(html).toContain('<td class="produto">Furadeira</td>');
    expect(html).toContain('<td class="marca-item">Makita</td>');
  });

  it('sem marca, a coluna mostra um traço', () => {
    expect(montarHtmlOrcamento(dados({ itens: [item(null)] }))).toContain('<td class="marca-item">—</td>');
  });
});

describe('montarHtmlOrcamento: deslocamento de entrega e retirada', () => {
  it('mostra a linha só quando há taxa', () => {
    expect(montarHtmlOrcamento(dados())).not.toContain('Deslocamento de entrega e retirada');
    const html = montarHtmlOrcamento(dados({ entregaCentavos: 25_000, totalCentavos: 25_000 }));
    expect(html).toContain('Deslocamento de entrega e retirada');
    expect(html).toContain('250,00');
  });
});

describe('montarHtmlOrcamento: assinaturas', () => {
  it('mostra apenas os papéis nas assinaturas, com local e data', () => {
    const html = montarHtmlOrcamento(dados());
    const assinaturas = html.slice(html.indexOf('<div class="assinaturas">'), html.indexOf('<div class="rodape">'));
    expect(assinaturas).toContain('LOCADOR(A)');
    expect(assinaturas).toContain('LOCATÁRIO(A)');
    expect(assinaturas).toContain('Local e data:');
    expect(assinaturas).not.toContain('Locadora Exemplo Ltda');
    expect(assinaturas).not.toContain('CNPJ');
    expect(assinaturas).not.toContain('Maria');
    expect(assinaturas).not.toContain('CPF');
  });

  it('escapa o nome do cliente e usa CNPJ para pessoa jurídica', () => {
    const html = montarHtmlOrcamento(dados({ cliente: { ...dados().cliente, tipo: 'PJ', documento: '11222333000181' } }));
    expect(html).not.toContain('Maria <Teste>');
    expect(html).toContain('Maria &lt;Teste&gt;');
    expect(html).toContain('CNPJ 11.222.333/0001-81');
  });

  it('mostra os papéis mesmo sem dados da empresa', () => {
    const html = montarHtmlOrcamento(dados({ empresa: null }));
    expect(html).toContain('LOCADOR(A)');
    expect(html).toContain('LOCATÁRIO(A)');
  });
});

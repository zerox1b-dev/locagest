import { describe, expect, it } from 'vitest';
import { montarHtmlContrato } from './contrato-html';

describe('montarHtmlContrato', () => {
  it('não preserva espaços de indentação no cabeçalho da empresa', () => {
    const html = montarHtmlContrato({
      titulo: 'Contrato',
      corpoHtml: '<p>Corpo do contrato</p>',
      empresa: {
        razaoSocial: 'Locadora Exemplo Ltda',
        cnpj: '11.222.333/0001-81',
        endereco: '',
        telefone: '',
        email: '',
        logotipo: null,
        logotipoMarcaDagua: false,
        rodape: null,
      },
    });

    expect(html).toContain('<body><div class="empresa">');
    expect(html).toMatch(/<\/div>\s*<\/div>\s*<\/div><p>Corpo do contrato<\/p>/);
    expect(html).toContain('Locadora Exemplo Ltda');
    expect(html).toContain('CNPJ 11.222.333/0001-81');
    expect(html).toMatch(/\.empresa\s*\{[^}]*white-space:\s*normal;/);
  });
});

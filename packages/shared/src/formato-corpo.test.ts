import { describe, expect, it } from 'vitest';
import { comMarcaHtml, ehCorpoHtml, htmlParaMarkdown, markdownParaHtml, MARCA_HTML, semMarcaHtml, textoPlanoDoHtml } from './formato-corpo';
import { analisarModelo } from './modelos-contrato';

const MD = `# CONTRATO DE LOCAÇÃO

Pelo presente instrumento, {{cliente.qualificacao}}.

## Cláusula 1ª - Objeto

- item um com **negrito**
- item dois

{{#se contrato.caucao}}
Caução: {{contrato.caucao}}
{{/se}}

{{tabela_itens}}

{{assinaturas}}`;

describe('marca de formato', () => {
  it('reconhece o HTML pela marca e devolve o corpo sem ela', () => {
    const corpo = comMarcaHtml('<p>oi</p>');
    expect(corpo.startsWith(MARCA_HTML)).toBe(true);
    expect(ehCorpoHtml(corpo)).toBe(true);
    expect(semMarcaHtml(corpo)).toBe('<p>oi</p>');
    expect(ehCorpoHtml('# Título\n\ntexto')).toBe(false);
    expect(semMarcaHtml('# Título')).toBe('# Título');
  });
});

describe('markdownParaHtml', () => {
  it('converte títulos, parágrafos, listas e negrito', () => {
    const html = markdownParaHtml(MD);
    expect(html).toContain('<h1>CONTRATO DE LOCAÇÃO</h1>');
    expect(html).toContain('<p>Pelo presente instrumento, {{cliente.qualificacao}}.</p>');
    expect(html).toContain('<h2>Cláusula 1ª - Objeto</h2>');
    expect(html).toContain('<ul><li><p>item um com <strong>negrito</strong></p></li><li><p>item dois</p></li></ul>');
  });

  it('marcas do sistema ficam em parágrafos próprios', () => {
    const html = markdownParaHtml(MD);
    expect(html).toContain('<p>{{#se contrato.caucao}}</p>');
    expect(html).toContain('<p>Caução: {{contrato.caucao}}</p>');
    expect(html).toContain('<p>{{/se}}</p>');
    expect(html).toContain('<p>{{tabela_itens}}</p>');
    expect(html).toContain('<p>{{assinaturas}}</p>');
  });

  it('escapa o que parece HTML no texto e mantém quebras de linha simples', () => {
    expect(markdownParaHtml('a < b & c\nsegunda linha')).toBe('<p>a &lt; b &amp; c<br>segunda linha</p>');
    expect(markdownParaHtml('<script>alert(1)</script>')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  });

  it('preserva vinte espaços entre pontos', () => {
    const texto = `.                    .`;
    const html = markdownParaHtml(texto);
    expect(html).toBe('<p>.                    .</p>');
  });
});

describe('htmlParaMarkdown', () => {
  it('preserva espaços repetidos ao voltar para Markdown', () => {
    const { markdown } = htmlParaMarkdown('<p>.                    .</p>');
    expect(markdown).toBe('.                    .');
  });

  it('volta ao mesmo Markdown de um texto sem formatação especial', () => {
    const { markdown, perdas } = htmlParaMarkdown(markdownParaHtml(MD));
    expect(perdas).toEqual([]);
    expect(markdown).toBe(
      [
        '# CONTRATO DE LOCAÇÃO',
        'Pelo presente instrumento, {{cliente.qualificacao}}.',
        '## Cláusula 1ª - Objeto',
        '- item um com **negrito**\n- item dois',
        '{{#se contrato.caucao}}',
        'Caução: {{contrato.caucao}}',
        '{{/se}}',
        '{{tabela_itens}}',
        '{{assinaturas}}',
      ].join('\n\n'),
    );
  });

  it('avisa o que o Markdown não guarda', () => {
    const html =
      '<h3>Sub</h3><p style="text-align: center"><em>inclinado</em> e <u>sublinhado</u> <span style="color: #b91c1c; font-size: 14pt">cor</span></p><ol><li><p>um</p></li></ol>';
    const { markdown, perdas } = htmlParaMarkdown(html);
    expect(perdas).toEqual(
      expect.arrayContaining(['títulos de 3º nível (viram título de cláusula)', 'alinhamento do texto', 'itálico', 'sublinhado', 'fonte, tamanho ou cor', 'listas numeradas (viram listas com marcador)']),
    );
    expect(markdown).toContain('## Sub');
    expect(markdown).toContain('inclinado e sublinhado cor');
    expect(markdown).toContain('- um');
  });

  it('decodifica entidades e mantém negrito sem asteriscos colados', () => {
    const { markdown } = htmlParaMarkdown('<p>R&amp;D &lt;ok&gt; <strong>forte</strong><strong> mais</strong></p>');
    expect(markdown).toContain('R&D <ok>');
    expect(markdown).not.toContain('****');
  });
});

describe('textoPlanoDoHtml e analisarModelo no HTML', () => {
  it('uma linha por parágrafo', () => {
    expect(textoPlanoDoHtml('<h1>Título</h1><p>um<br>dois</p><ul><li><p>item</p></li></ul>')).toBe('Título\num\ndois\nitem');
  });

  it('acha os mesmos problemas no HTML e no Markdown equivalente', () => {
    const md = '# Contrato\n\nOlá {{cliente.nomee}}\n\n{{tabela_itens}} texto junto';
    const doMd = analisarModelo(md).problemas.map((p) => p.mensagem);
    const doHtml = analisarModelo(comMarcaHtml(markdownParaHtml(md))).problemas.map((p) => p.mensagem);
    expect(doHtml).toEqual(doMd);
    expect(doHtml.length).toBe(2);
  });

  it('campos separados por formatação dentro das chaves ainda são reconhecidos', () => {
    const html = comMarcaHtml('<p>Cliente: {{cliente.<strong>nome</strong>}}</p>');
    expect(analisarModelo(html).problemas).toEqual([]);
    expect(analisarModelo(html).campos).toEqual(['cliente.nome']);
  });

  it('o modelo padrão (Markdown) converte e continua sem problemas', () => {
    const html = comMarcaHtml(markdownParaHtml(MD));
    expect(analisarModelo(html).problemas).toEqual(analisarModelo(MD).problemas);
  });
});

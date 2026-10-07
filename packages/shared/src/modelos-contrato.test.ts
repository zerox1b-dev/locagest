import { describe, expect, it } from 'vitest';
import { analisarModelo, CAMPOS_MODELO, salvarModeloSchema } from './modelos-contrato';

describe('analisarModelo', () => {
  it('aceita um texto com campos conhecidos e lista os usados', () => {
    const r = analisarModelo('Locatário: {{cliente.nome}}, valor {{ contrato.valor_total }}.\n\n{{tabela_itens}}');
    expect(r.problemas).toEqual([]);
    expect(r.campos).toEqual(['cliente.nome', 'contrato.valor_total', 'tabela_itens']);
  });

  it('aponta campo desconhecido com a linha', () => {
    const r = analisarModelo('Linha 1\nLinha 2 {{cliente.apelido}}');
    expect(r.problemas).toHaveLength(1);
    expect(r.problemas[0]).toMatchObject({ linha: 2 });
    expect(r.problemas[0]!.mensagem).toContain('cliente.apelido');
  });

  it('aponta chave aberta sem fechar e fechada sem abrir', () => {
    expect(analisarModelo('Olá {{cliente.nome').problemas[0]).toMatchObject({ linha: 1 });
    expect(analisarModelo('a\nb }} c').problemas[0]).toMatchObject({ linha: 2 });
  });

  it('aponta campo vazio', () => {
    expect(analisarModelo('x {{ }} y').problemas[0]!.mensagem).toContain('vazio');
  });

  it('confere os blocos {{#se}}', () => {
    expect(analisarModelo('{{#se contrato.caucao}}Caução {{contrato.caucao}}{{/se}}').problemas).toEqual([]);
    expect(analisarModelo('{{#se contrato.caucao}}sem fechar').problemas[0]!.mensagem).toContain('não foi fechado');
    expect(analisarModelo('sobrou {{/se}}').problemas[0]!.mensagem).toContain('sem um {{#se');
    expect(analisarModelo('{{#se campo.falso}}x{{/se}}').problemas[0]!.mensagem).toContain('campo conhecido');
    expect(analisarModelo('{{#se tabela_itens}}x{{/se}}').problemas).toHaveLength(1);
    const aninhado = analisarModelo('{{#se contrato.caucao}}{{#se contrato.multa_atraso}}x{{/se}}{{/se}}');
    expect(aninhado.problemas.some((p) => p.mensagem.includes('dentro de outro'))).toBe(true);
  });

  it('exige os blocos prontos sozinhos numa linha', () => {
    expect(analisarModelo('Veja a tabela:\n{{tabela_itens}}\nfim').problemas).toEqual([]);
    expect(analisarModelo('Itens: {{tabela_itens}}').problemas[0]!.mensagem).toContain('sozinho numa linha');
    expect(analisarModelo('{{assinaturas}} fim').problemas).toHaveLength(1);
  });

  it('conta linhas também com quebra de linha do Windows', () => {
    expect(analisarModelo('a\r\nb\r\n{{x.y}}').problemas[0]!.linha).toBe(3);
  });

  it('todo campo do catálogo é reconhecido', () => {
    const texto = CAMPOS_MODELO.map((c) => `{{${c.chave}}}`).join('\n');
    expect(analisarModelo(texto).problemas).toEqual([]);
  });
});

describe('salvarModeloSchema', () => {
  it('normaliza o texto e exige nome e corpo', () => {
    const r = salvarModeloSchema.parse({ nome: '  Meu modelo ', corpo: '  # Contrato\r\ntexto  ' });
    expect(r).toEqual({ nome: 'Meu modelo', corpo: '# Contrato\ntexto', ativo: true });
    expect(salvarModeloSchema.safeParse({ nome: 'A', corpo: 'x' }).success).toBe(false);
    expect(salvarModeloSchema.safeParse({ nome: 'Modelo', corpo: '   ' }).success).toBe(false);
  });
});

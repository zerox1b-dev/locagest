import { describe, expect, it } from 'vitest';
import { alternarPrefixoDeLinha, envolverSelecao, inserirBloco, inserirNoCursor, limitesDaLinha } from './editor-modelo';

describe('alternarPrefixoDeLinha', () => {
  it('coloca o prefixo na linha do cursor', () => {
    const r = alternarPrefixoDeLinha('um\ndois\ntres', 5, 5, '## ');
    expect(r.texto).toBe('um\n## dois\ntres');
    expect([r.inicio, r.fim]).toEqual([3, 10]);
  });

  it('tira o prefixo quando já está', () => {
    expect(alternarPrefixoDeLinha('## dois', 3, 3, '## ').texto).toBe('dois');
  });

  it('troca um prefixo por outro', () => {
    expect(alternarPrefixoDeLinha('# titulo', 0, 0, '## ').texto).toBe('## titulo');
    expect(alternarPrefixoDeLinha('- item', 0, 0, '# ').texto).toBe('# item');
  });

  it('vale para várias linhas e deixa as vazias em paz', () => {
    const r = alternarPrefixoDeLinha('a\n\nb\nc', 0, 5, '- ');
    expect(r.texto).toBe('- a\n\n- b\n- c');
    expect(alternarPrefixoDeLinha(r.texto, r.inicio, r.fim, '- ').texto).toBe('a\n\nb\nc');
  });
});

describe('envolverSelecao', () => {
  it('envolve o texto escolhido', () => {
    const r = envolverSelecao('uma palavra aqui', 4, 11, '**', 'texto');
    expect(r.texto).toBe('uma **palavra** aqui');
    expect(r.texto.slice(r.inicio, r.fim)).toBe('palavra');
  });

  it('sem seleção, insere um exemplo já selecionado', () => {
    const r = envolverSelecao('abc', 3, 3, '**', 'texto');
    expect(r.texto).toBe('abc**texto**');
    expect(r.texto.slice(r.inicio, r.fim)).toBe('texto');
  });
});

describe('inserirNoCursor e inserirBloco', () => {
  it('insere no cursor e substitui a seleção', () => {
    const r = inserirNoCursor('Olá , tudo bem', 4, 4, '{{cliente.nome}}');
    expect(r.texto).toBe('Olá {{cliente.nome}}, tudo bem');
    expect(r.inicio).toBe(4 + '{{cliente.nome}}'.length);
    expect(inserirNoCursor('abc XXX def', 4, 7, 'Y').texto).toBe('abc Y def');
  });

  it('o bloco ganha uma linha só para ele', () => {
    expect(inserirBloco('', 0, 0, '{{tabela_itens}}').texto).toBe('{{tabela_itens}}\n');
    expect(inserirBloco('Texto', 5, 5, '{{tabela_itens}}').texto).toBe('Texto\n\n{{tabela_itens}}\n');
    expect(inserirBloco('Antes\n\nDepois', 7, 7, '{{assinaturas}}').texto).toBe('Antes\n\n{{assinaturas}}\n\nDepois');
    expect(inserirBloco('Antes\nDepois', 6, 6, '{{assinaturas}}').texto).toBe('Antes\n\n{{assinaturas}}\n\nDepois');
  });
});

describe('limitesDaLinha', () => {
  it('acha o começo e o fim de cada linha', () => {
    const t = 'um\ndois\ntres';
    expect(limitesDaLinha(t, 1)).toEqual([0, 2]);
    expect(limitesDaLinha(t, 2)).toEqual([3, 7]);
    expect(limitesDaLinha(t, 3)).toEqual([8, 12]);
    expect(limitesDaLinha(t, 9)).toEqual([12, 12]);
  });
});

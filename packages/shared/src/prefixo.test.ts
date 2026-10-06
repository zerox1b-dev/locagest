import { describe, expect, it } from 'vitest';
import { codigoDaUnidade, PREFIXO_REGEX, sugerirPrefixo } from './prefixo';

describe('sugerirPrefixo', () => {
  it('usa as 3 primeiras letras da primeira palavra', () => {
    expect(sugerirPrefixo('Notebook')).toBe('NOT');
    expect(sugerirPrefixo('Betoneira 400L')).toBe('BET');
  });

  it('ignora acentos e palavras de ligação', () => {
    expect(sugerirPrefixo('Máquina de solda')).toBe('MAQ');
    expect(sugerirPrefixo('  de Andaime ')).toBe('AND');
  });

  it('não repete prefixo já usado', () => {
    const usados = new Set(['NOT']);
    const p = sugerirPrefixo('Notebook', usados);
    expect(p).not.toBe('NOT');
    expect(PREFIXO_REGEX.test(p)).toBe(true);
  });

  it('usa as iniciais quando a primeira tentativa está tomada', () => {
    expect(sugerirPrefixo('Martelo Demolidor', new Set(['MAR']))).toBe('MD');
  });

  it('cai para número no fim quando tudo está tomado', () => {
    const usados = new Set(['NOT', 'NOTE', 'NOTEB']);
    expect(sugerirPrefixo('Notebook', usados)).toBe('NOT2');
  });

  it('devolve vazio sem letras', () => {
    expect(sugerirPrefixo('')).toBe('');
    expect(sugerirPrefixo('--')).toBe('');
  });
});

describe('codigoDaUnidade', () => {
  it('numera com dois dígitos ou mais', () => {
    expect(codigoDaUnidade('NOT', 1)).toBe('NOT01');
    expect(codigoDaUnidade('NOT', 12)).toBe('NOT12');
    expect(codigoDaUnidade('NOT', 123)).toBe('NOT123');
  });
});

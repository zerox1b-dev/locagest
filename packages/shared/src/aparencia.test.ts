import { describe, expect, it } from 'vitest';
import { APARENCIA_PADRAO, aparenciaSchema, contrasteComBranco, CORES_SUGERIDAS, FONTES, problemaDaCor, variaveisCss } from './aparencia';

describe('contraste da cor de destaque', () => {
  it('calcula o contraste com branco', () => {
    expect(contrasteComBranco('#FFFFFF')).toBeCloseTo(1, 1);
    expect(contrasteComBranco('#000000')).toBeCloseTo(21, 0);
    expect(contrasteComBranco('#767676')).toBeGreaterThan(4.5); // o cinza mais claro que ainda passa no AA
    expect(contrasteComBranco('#777777')).toBeLessThan(4.6);
  });

  it('o padrão e todas as cores sugeridas servem como destaque', () => {
    expect(problemaDaCor(APARENCIA_PADRAO.corDestaque)).toBeNull();
    for (const c of CORES_SUGERIDAS) expect(problemaDaCor(c.hex), c.rotulo).toBeNull();
  });

  it('recusa cor clara demais e formato inválido, com mensagem clara', () => {
    expect(problemaDaCor('#FACC15')).toContain('clara demais');
    expect(problemaDaCor('#FFFFFF')).toContain('clara demais');
    expect(problemaDaCor('azul')).toContain('#RRGGBB');
    expect(problemaDaCor('#12345')).toContain('#RRGGBB');
  });
});

describe('aparenciaSchema', () => {
  it('aceita e normaliza a cor para maiúsculas', () => {
    expect(aparenciaSchema.parse({ corDestaque: ' #15803d ', fonte: 'open-sans', arredondamento: 'grande' })).toEqual({
      corDestaque: '#15803D',
      fonte: 'open-sans',
      arredondamento: 'grande',
      fundoLogin: 'automatico',
    });
  });

  it('recusa fonte e arredondamento fora da lista e cor sem contraste', () => {
    expect(aparenciaSchema.safeParse({ ...APARENCIA_PADRAO, fonte: 'comic-sans' }).success).toBe(false);
    expect(aparenciaSchema.safeParse({ ...APARENCIA_PADRAO, arredondamento: 'redondo' }).success).toBe(false);
    const r = aparenciaSchema.safeParse({ ...APARENCIA_PADRAO, corDestaque: '#FFEE00' });
    expect(r.success).toBe(false);
  });
});

describe('variaveisCss', () => {
  it('traduz a aparência em tokens', () => {
    expect(variaveisCss(APARENCIA_PADRAO)).toEqual({
      '--cor-destaque': '#0067C0',
      '--fonte': expect.stringContaining('Segoe UI Variable Text'),
      '--radius': '0.5rem',
    });
    expect(variaveisCss({ corDestaque: '#0F766E', fonte: 'ibm-plex-sans', arredondamento: 'reto' })).toMatchObject({
      '--cor-destaque': '#0F766E',
      '--fonte': expect.stringContaining('IBM Plex Sans Variable'),
      '--radius': '0rem',
    });
  });

  it('o catálogo de fontes não repete chave', () => {
    expect(new Set(FONTES.map((f) => f.chave)).size).toBe(FONTES.length);
  });
});

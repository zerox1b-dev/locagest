import { describe, expect, it } from 'vitest';
import { aparenciaSchema, APARENCIA_PADRAO } from './aparencia';
import { CHAVES_FUNDO_LOGIN, divisaoDoCnae, fundoDaDivisao, fundoEfetivoDoLogin } from './fundos-login';

describe('divisão do CNAE', () => {
  it('pega os dois primeiros dígitos do código, em qualquer formato', () => {
    expect(divisaoDoCnae('4399103')).toBe('43');
    expect(divisaoDoCnae(4399103)).toBe('43');
    expect(divisaoDoCnae('4399103 - Obras de alvenaria')).toBe('43');
    expect(divisaoDoCnae('77.32-2-01')).toBe('77');
    expect(divisaoDoCnae('0111301')).toBe('01');
  });

  it('sem código legível devolve null', () => {
    for (const ruim of [null, undefined, '', 'sem código', '12']) expect(divisaoDoCnae(ruim as string | null)).toBeNull();
  });
});

describe('cena de cada divisão', () => {
  it.each([
    ['01', 'agro'],
    ['03', 'agro'],
    ['05', 'industria'],
    ['10', 'industria'],
    ['33', 'industria'],
    ['35', 'servicos'],
    ['39', 'servicos'],
    ['41', 'obra'],
    ['43', 'obra'],
    ['45', 'comercio'],
    ['47', 'comercio'],
    ['53', 'comercio'],
    ['55', 'servicos'],
    ['62', 'servicos'],
    ['77', 'obra'],
    ['78', 'servicos'],
    ['99', 'servicos'],
  ])('divisão %s usa a cena %s', (divisao, cena) => {
    expect(fundoDaDivisao(divisao)).toBe(cena);
  });

  it('todas as divisões de 01 a 99 caem numa cena existente; as que não existem no CNAE, no padrão', () => {
    for (let n = 1; n <= 99; n++) expect(CHAVES_FUNDO_LOGIN).toContain(fundoDaDivisao(String(n).padStart(2, '0')));
    for (const sem of ['04', '34', '40', '44', '54', '57', '67', '76', '83']) expect(fundoDaDivisao(sem)).not.toBe(undefined);
    expect(fundoDaDivisao(null)).toBe('padrao');
    expect(fundoDaDivisao('x')).toBe('padrao');
    expect(fundoDaDivisao('00')).toBe('padrao');
  });
});

describe('fundo que o login mostra', () => {
  it('automático segue o ramo da empresa; sem ramo, o padrão', () => {
    expect(fundoEfetivoDoLogin('automatico', '43')).toBe('obra');
    expect(fundoEfetivoDoLogin('automatico', null)).toBe('padrao');
  });

  it('uma escolha fixa vale sempre, qualquer que seja o ramo', () => {
    expect(fundoEfetivoDoLogin('agro', '43')).toBe('agro');
    expect(fundoEfetivoDoLogin('padrao', '77')).toBe('padrao');
  });
});

describe('aparência com o fundo do login', () => {
  it('sem escolha vale o automático; recusa imagem desconhecida', () => {
    const base = { corDestaque: '#0067C0', fonte: 'sistema', arredondamento: 'medio' };
    expect(aparenciaSchema.parse(base).fundoLogin).toBe('automatico');
    expect(aparenciaSchema.parse({ ...base, fundoLogin: 'obra' }).fundoLogin).toBe('obra');
    expect(aparenciaSchema.safeParse({ ...base, fundoLogin: 'praia' }).success).toBe(false);
    expect(APARENCIA_PADRAO.fundoLogin).toBe('automatico');
  });
});

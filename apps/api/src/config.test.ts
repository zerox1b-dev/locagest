import { describe, expect, it } from 'vitest';
import { carregarConfig } from './config';

describe('SEM_LOGIN', () => {
  it('fica desligado por padrão', () => {
    expect(carregarConfig({}).semLogin).toBe(false);
  });

  it('liga só com host local', () => {
    expect(carregarConfig({ SEM_LOGIN: '1', HOST: '127.0.0.1' }).semLogin).toBe(true);
  });

  it('recusa abrir sem login para a rede (host 0.0.0.0, que é o padrão)', () => {
    expect(() => carregarConfig({ SEM_LOGIN: '1' })).toThrow(/HOST local/);
    expect(() => carregarConfig({ SEM_LOGIN: 'true', HOST: '0.0.0.0' })).toThrow(/HOST local/);
  });
});

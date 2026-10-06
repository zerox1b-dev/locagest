import { describe, expect, it } from 'vitest';
import {
  formatarCnpj,
  formatarCpf,
  formatarDocumento,
  formatarTelefone,
  mascararDocumentoDigitado,
  mascararTelefoneDigitado,
  normalizarDocumento,
  tipoDoDocumento,
  validarCnpj,
  validarCpf,
} from './documentos';

// Números de exemplo usados em documentação pública; não pertencem a ninguém.
describe('CPF', () => {
  it('aceita CPF válido, com ou sem pontuação', () => {
    expect(validarCpf('529.982.247-25')).toBe(true);
    expect(validarCpf('52998224725')).toBe(true);
  });

  it('recusa dígito errado, tamanho errado e repetidos', () => {
    expect(validarCpf('529.982.247-24')).toBe(false);
    expect(validarCpf('5299822472')).toBe(false);
    expect(validarCpf('111.111.111-11')).toBe(false);
    expect(validarCpf('')).toBe(false);
    expect(validarCpf('abc.def.ghi-jk')).toBe(false);
  });
});

describe('CNPJ', () => {
  it('aceita CNPJ numérico válido', () => {
    expect(validarCnpj('11.222.333/0001-81')).toBe(true);
    expect(validarCnpj('00.000.000/0001-91')).toBe(true);
  });

  it('aceita CNPJ alfanumérico (exemplo da Receita Federal)', () => {
    expect(validarCnpj('12.ABC.345/01DE-35')).toBe(true);
    expect(validarCnpj('12abc34501de35')).toBe(true);
  });

  it('recusa dígito errado e repetidos', () => {
    expect(validarCnpj('11.222.333/0001-82')).toBe(false);
    expect(validarCnpj('12.ABC.345/01DE-36')).toBe(false);
    expect(validarCnpj('00.000.000/0000-00')).toBe(false);
    expect(validarCnpj('1122233300018')).toBe(false);
  });

  it('não aceita letra nos dígitos verificadores', () => {
    expect(validarCnpj('12.ABC.345/01DE-3A')).toBe(false);
  });
});

describe('formatação', () => {
  it('normaliza e formata', () => {
    expect(normalizarDocumento('11.222.333/0001-81')).toBe('11222333000181');
    expect(normalizarDocumento('12.abc.345/01de-35')).toBe('12ABC34501DE35');
    expect(formatarCpf('52998224725')).toBe('529.982.247-25');
    expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81');
    expect(formatarDocumento('52998224725')).toBe('529.982.247-25');
    expect(formatarDocumento('123')).toBe('123');
  });

  it('descobre o tipo pelo tamanho', () => {
    expect(tipoDoDocumento('529.982.247-25')).toBe('PF');
    expect(tipoDoDocumento('11222333000181')).toBe('PJ');
    expect(tipoDoDocumento('123')).toBeNull();
  });

  it('aplica a máscara enquanto digita', () => {
    expect(mascararDocumentoDigitado('PF', '5299')).toBe('529.9');
    expect(mascararDocumentoDigitado('PF', '529982247')).toBe('529.982.247');
    expect(mascararDocumentoDigitado('PF', '52998224725999')).toBe('529.982.247-25');
    expect(mascararDocumentoDigitado('PJ', '112223330001')).toBe('11.222.333/0001');
    expect(mascararDocumentoDigitado('PJ', '11222333000181')).toBe('11.222.333/0001-81');
    expect(mascararDocumentoDigitado('PJ', '12abc34501de35')).toBe('12.ABC.345/01DE-35');
  });

  it('formata telefone fixo e celular', () => {
    expect(formatarTelefone('1133334444')).toBe('(11) 3333-4444');
    expect(formatarTelefone('11999998888')).toBe('(11) 99999-8888');
    expect(mascararTelefoneDigitado('11999')).toBe('(11) 999');
    expect(mascararTelefoneDigitado('11999998888')).toBe('(11) 99999-8888');
  });
});

/**
 * Documentos e contatos brasileiros: validação e máscaras.
 * O sistema guarda o documento só com caracteres, sem pontuação, e exibe com máscara.
 * Desde 2026 há CNPJ alfanumérico (letras nas 12 primeiras posições); a conta dos dígitos
 * verificadores é a mesma, usando o valor do caractere ASCII menos 48.
 */

/** Remove pontuação e espaços; letras ficam maiúsculas (CNPJ alfanumérico). */
export function normalizarDocumento(texto: string): string {
  return texto.replace(/[^0-9a-zA-Z]/g, '').toUpperCase();
}

export const somenteDigitos = (texto: string) => texto.replace(/\D/g, '');

const valorDoCaractere = (c: string) => c.charCodeAt(0) - 48;

function digitoVerificador(base: string, pesos: number[]): number {
  const soma = base.split('').reduce((acc, c, i) => acc + valorDoCaractere(c) * pesos[i]!, 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

const PESOS_CNPJ_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_CNPJ_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_CPF_1 = [10, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_CPF_2 = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

export function validarCpf(documento: string): boolean {
  const d = normalizarDocumento(documento);
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const d1 = digitoVerificador(d.slice(0, 9), PESOS_CPF_1);
  const d2 = digitoVerificador(d.slice(0, 10), PESOS_CPF_2);
  return d1 === Number(d[9]) && d2 === Number(d[10]);
}

export function validarCnpj(documento: string): boolean {
  const d = normalizarDocumento(documento);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || /^(.)\1{13}$/.test(d)) return false;
  const d1 = digitoVerificador(d.slice(0, 12), PESOS_CNPJ_1);
  const d2 = digitoVerificador(d.slice(0, 13), PESOS_CNPJ_2);
  return d1 === Number(d[12]) && d2 === Number(d[13]);
}

export type TipoCliente = 'PF' | 'PJ';

/** Pelo tamanho: 11 posições é CPF, 14 é CNPJ. */
export function tipoDoDocumento(documento: string): TipoCliente | null {
  const n = normalizarDocumento(documento).length;
  return n === 11 ? 'PF' : n === 14 ? 'PJ' : null;
}

export function validarDocumento(tipo: TipoCliente, documento: string): boolean {
  return tipo === 'PF' ? validarCpf(documento) : validarCnpj(documento);
}

export function formatarCpf(documento: string): string {
  const d = normalizarDocumento(documento);
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : documento;
}

export function formatarCnpj(documento: string): string {
  const d = normalizarDocumento(documento);
  return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : documento;
}

/** Formata CPF ou CNPJ conforme o tamanho; se incompleto, devolve como está. */
export function formatarDocumento(documento: string): string {
  const n = normalizarDocumento(documento).length;
  return n === 11 ? formatarCpf(documento) : n === 14 ? formatarCnpj(documento) : documento;
}

/** Máscara progressiva para o campo de digitação (vai formatando enquanto a pessoa digita). */
export function mascararDocumentoDigitado(tipo: TipoCliente, texto: string): string {
  const d = normalizarDocumento(texto).slice(0, tipo === 'PF' ? 11 : 14);
  if (tipo === 'PF') {
    return d
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
  }
  return d
    .replace(/^(.{2})(.)/, '$1.$2')
    .replace(/^(.{2})\.(.{3})(.)/, '$1.$2.$3')
    .replace(/^(.{2})\.(.{3})\.(.{3})(.)/, '$1.$2.$3/$4')
    .replace(/^(.{2})\.(.{3})\.(.{3})\/(.{4})(.)/, '$1.$2.$3/$4-$5');
}

// ---------- Telefone, CEP, UF ----------

/** Telefone brasileiro com DDD: 10 (fixo) ou 11 dígitos (celular). */
export const telefoneValido = (telefone: string) => /^\d{10,11}$/.test(somenteDigitos(telefone));

export function formatarTelefone(telefone: string): string {
  const d = somenteDigitos(telefone);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return telefone;
}

export function mascararTelefoneDigitado(texto: string): string {
  const d = somenteDigitos(texto).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export const cepValido = (cep: string) => /^\d{8}$/.test(somenteDigitos(cep));

export function formatarCep(cep: string): string {
  const d = somenteDigitos(cep);
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : cep;
}

export function mascararCepDigitado(texto: string): string {
  const d = somenteDigitos(texto).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;
export type Uf = (typeof UFS)[number];

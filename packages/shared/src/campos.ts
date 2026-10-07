import { z } from 'zod';
import { somenteDigitos, telefoneValido } from './documentos';

/** Campos de formulário que se repetem (cliente, empresa...): texto, e-mail e telefone opcionais, já normalizados. */

export const textoOpcional = (max: number, mensagem: string) =>
  z
    .string()
    .trim()
    .max(max, mensagem)
    .nullish()
    .transform((v) => (v ? v : null));

export const emailOpcional = z
  .string()
  .trim()
  .toLowerCase()
  .max(120, 'O e-mail é longo demais.')
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Informe um e-mail válido.');

/** Só os dígitos, com DDD (10 ou 11). */
export const telefoneOpcional = z
  .string()
  .nullish()
  .transform((v) => (v ? somenteDigitos(v) : null))
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || telefoneValido(v), 'Informe o telefone com DDD (10 ou 11 dígitos).');

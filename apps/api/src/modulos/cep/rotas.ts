import { cepValido, somenteDigitos } from '@locagest/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErroNegocio } from '../../erros';
import { validar } from '../../validacao';
import type { ConsultaCep } from './consulta-cep';

const cepSchema = z.object({ cep: z.string().trim().max(12) });

export function rotasCep(app: FastifyInstance, consulta: ConsultaCep): void {
  app.get('/api/cep/:cep', async (req) => {
    const cep = somenteDigitos(validar(cepSchema, req.params).cep);
    // Confere o formato antes de chamar a fonte externa.
    if (!cepValido(cep)) throw new ErroNegocio('O CEP precisa ter 8 dígitos.', 400, { cep: 'O CEP precisa ter 8 dígitos.' });
    return consulta.consultar(cep);
  });
}

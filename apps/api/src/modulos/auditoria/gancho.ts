import type { FastifyInstance } from 'fastify';
import { REGRAS_POR_ROTA } from './regras';
import type { AuditoriaServico } from './servico';

declare module 'fastify' {
  interface FastifyRequest {
    /** Corpo da resposta, guardado só para a auditoria montar a frase (número do documento, login...). */
    corpoDaResposta?: unknown;
  }
}

/**
 * Um único gancho registra a auditoria de toda ação que mexe nos dados e deu certo, pela tabela de regras
 * (`regras.ts`). Fica fora das rotas de propósito: uma rota nova não "esquece" de auditar, e uma falha ao
 * gravar o registro nunca derruba a ação do usuário.
 */
export function registrarGanchoDeAuditoria(app: FastifyInstance, servico: AuditoriaServico): void {
  app.addHook('preSerialization', async (req, _reply, payload) => {
    req.corpoDaResposta = payload;
    return payload;
  });

  app.addHook('onResponse', async (req, reply) => {
    if (reply.statusCode >= 400 || !req.usuario) return;
    const regra = REGRAS_POR_ROTA.get(`${req.method} ${req.routeOptions.url}`);
    if (!regra) return;
    try {
      const contexto = {
        params: (req.params ?? {}) as Record<string, string>,
        corpo: (req.corpoDaResposta && typeof req.corpoDaResposta === 'object' ? req.corpoDaResposta : {}) as Record<string, unknown>,
      };
      servico.registrar({
        usuarioId: req.usuario.id,
        entidade: regra.entidade,
        entidadeId: regra.id(contexto),
        acao: regra.acao,
        resumo: regra.resumo(contexto),
      });
    } catch (erro) {
      console.error('Não foi possível gravar a auditoria:', erro);
    }
  });
}

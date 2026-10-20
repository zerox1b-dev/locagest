import type { EntidadeAuditoria } from '@locagest/shared';

/** O que a regra enxerga de uma requisição que deu certo: parâmetros da rota e o corpo da resposta. */
export interface Contexto {
  params: Record<string, string>;
  // O corpo é o DTO devolvido pela rota; as regras só leem campos de identificação (número, login, nome).
  corpo: Record<string, any>;
}

export interface Regra {
  metodo: 'POST' | 'PUT' | 'DELETE';
  /** Padrão da rota como registrado no Fastify (`/api/orcamentos/:id/aprovar`). */
  rota: string;
  entidade: EntidadeAuditoria;
  acao: string;
  /** Identificador do registro afetado, quando existe. */
  id(c: Contexto): number | null;
  /** Frase pronta. Nunca inclui dados pessoais (CPF, CNPJ de cliente, senha): só números de documento, logins e nomes de modelo. */
  resumo(c: Contexto): string;
}

const idDaResposta = (c: Contexto) => (typeof c.corpo.id === 'number' ? c.corpo.id : null);
const idDaRota = (c: Contexto) => (c.params.id ? Number(c.params.id) : null);

function orcamento(metodo: Regra['metodo'], rota: string, acao: string, texto: (n: string) => string): Regra {
  return { metodo, rota, entidade: 'orcamento', acao, id: idDaResposta, resumo: (c) => texto(String(c.corpo.numero ?? `#${c.corpo.id}`)) };
}

function contrato(metodo: Regra['metodo'], rota: string, acao: string, texto: (n: string) => string): Regra {
  return { metodo, rota, entidade: 'contrato', acao, id: idDaResposta, resumo: (c) => texto(String(c.corpo.numero ?? `#${c.corpo.id}`)) };
}

const versaoDoPdf = (c: Contexto) => c.corpo.documentos?.[0]?.versao ?? c.corpo.pdfs?.[0]?.versao ?? 1;

export const REGRAS: Regra[] = [
  orcamento('POST', '/api/orcamentos', 'criou', (n) => `Orçamento ${n} criado`),
  orcamento('PUT', '/api/orcamentos/:id', 'editou', (n) => `Orçamento ${n} editado`),
  { metodo: 'DELETE', rota: '/api/orcamentos/:id', entidade: 'orcamento', acao: 'excluiu', id: idDaRota, resumo: (c) => `Rascunho de orçamento #${c.params.id} excluído` },
  {
    metodo: 'POST',
    rota: '/api/orcamentos/:id/gerar-pdf',
    entidade: 'orcamento',
    acao: 'gerou o PDF',
    id: idDaResposta,
    resumo: (c) => `Orçamento ${c.corpo.numero}: PDF gerado (versão ${versaoDoPdf(c)})`,
  },
  orcamento('POST', '/api/orcamentos/:id/aprovar', 'aprovou', (n) => `Orçamento ${n} aprovado (estoque reservado)`),
  orcamento('POST', '/api/orcamentos/:id/recusar', 'recusou', (n) => `Orçamento ${n} recusado`),
  orcamento('POST', '/api/orcamentos/:id/arquivar', 'arquivou', (n) => `Orçamento ${n} arquivado`),
  orcamento('POST', '/api/orcamentos/:id/desarquivar', 'desarquivou', (n) => `Orçamento ${n} desarquivado`),
  orcamento('POST', '/api/orcamentos/:id/liberar-reserva', 'liberou a reserva', (n) => `Reserva do orçamento ${n} liberada`),

  contrato('POST', '/api/contratos', 'criou', (n) => `Contrato ${n} criado`),
  contrato('PUT', '/api/contratos/:id', 'editou', (n) => `Contrato ${n} editado (dados e equipamentos)`),
  contrato('PUT', '/api/contratos/:id/condicoes', 'definiu modelo e condições', (n) => `Contrato ${n}: modelo e condições salvos`),
  contrato('PUT', '/api/contratos/:id/testemunhas', 'definiu as testemunhas', (n) => `Contrato ${n}: cliente conferido e testemunhas salvas`),
  { metodo: 'DELETE', rota: '/api/contratos/:id', entidade: 'contrato', acao: 'excluiu', id: idDaRota, resumo: (c) => `Rascunho de contrato #${c.params.id} excluído` },
  {
    metodo: 'POST',
    rota: '/api/contratos/:id/gerar-pdf',
    entidade: 'contrato',
    acao: 'gerou o PDF',
    id: idDaResposta,
    resumo: (c) => `Contrato ${c.corpo.numero}: PDF gerado (versão ${versaoDoPdf(c)})`,
  },
  contrato('POST', '/api/contratos/:id/ativar', 'ativou', (n) => `Contrato ${n} ativado`),
  contrato('PUT', '/api/contratos/:id/assinado', 'anexou o PDF assinado', (n) => `Contrato ${n}: PDF assinado anexado`),
  contrato('POST', '/api/contratos/:id/encerrar', 'encerrou', (n) => `Contrato ${n} encerrado (equipamentos devolvidos)`),
  contrato('POST', '/api/contratos/:id/arquivar', 'arquivou', (n) => `Contrato ${n} arquivado`),
  contrato('POST', '/api/contratos/:id/desarquivar', 'desarquivou', (n) => `Contrato ${n} desarquivado`),
  contrato('POST', '/api/contratos/:id/cancelar', 'cancelou', (n) => `Contrato ${n} cancelado`),
  contrato('POST', '/api/contratos/:id/renovar', 'renovou', (n) => `Contrato ${n} renovado`),

  { metodo: 'POST', rota: '/api/usuarios', entidade: 'usuario', acao: 'criou', id: idDaResposta, resumo: (c) => `Usuário ${c.corpo.login} criado (${c.corpo.perfil === 'admin' ? 'administrador' : 'usuário'})` },
  { metodo: 'PUT', rota: '/api/usuarios/:id', entidade: 'usuario', acao: 'editou', id: idDaResposta, resumo: (c) => `Usuário ${c.corpo.login} editado${c.corpo.ativo === false ? ' (desativado)' : ''}` },
  { metodo: 'POST', rota: '/api/usuarios/:id/redefinir-senha', entidade: 'usuario', acao: 'redefiniu a senha', id: idDaRota, resumo: (c) => `Senha do usuário #${c.params.id} redefinida` },

  { metodo: 'POST', rota: '/api/modelos-contrato', entidade: 'modelo', acao: 'criou', id: idDaResposta, resumo: (c) => `Modelo "${c.corpo.nome}" criado` },
  { metodo: 'PUT', rota: '/api/modelos-contrato/:id', entidade: 'modelo', acao: 'editou', id: idDaResposta, resumo: (c) => `Modelo "${c.corpo.nome}" editado (versão ${c.corpo.versao})` },
  { metodo: 'POST', rota: '/api/modelos-contrato/:id/duplicar', entidade: 'modelo', acao: 'duplicou', id: idDaResposta, resumo: (c) => `Modelo "${c.corpo.nome}" criado como cópia` },
  { metodo: 'DELETE', rota: '/api/modelos-contrato/:id', entidade: 'modelo', acao: 'excluiu', id: idDaRota, resumo: (c) => `Modelo #${c.params.id} excluído` },

  { metodo: 'PUT', rota: '/api/empresa', entidade: 'empresa', acao: 'editou', id: () => null, resumo: () => 'Dados da empresa alterados' },
  { metodo: 'PUT', rota: '/api/empresa/logotipo', entidade: 'empresa', acao: 'trocou o logotipo', id: () => null, resumo: () => 'Logotipo da empresa trocado' },
  { metodo: 'DELETE', rota: '/api/empresa/logotipo', entidade: 'empresa', acao: 'removeu o logotipo', id: () => null, resumo: () => 'Logotipo da empresa removido' },

  { metodo: 'PUT', rota: '/api/configuracoes/padroes', entidade: 'configuracao', acao: 'alterou', id: () => null, resumo: () => 'Padrões do sistema alterados (prazos, condições, avisos e numeração)' },
  { metodo: 'POST', rota: '/api/backup/restaurar', entidade: 'configuracao', acao: 'preparou restauração', id: () => null, resumo: () => 'Backup enviado para restauração (vale no próximo início do sistema)' },
  { metodo: 'POST', rota: '/api/perfis', entidade: 'configuracao', acao: 'criou perfil de acesso', id: idDaResposta, resumo: (c) => `Perfil de acesso "${c.corpo.nome}" criado` },
  { metodo: 'PUT', rota: '/api/perfis/:id', entidade: 'configuracao', acao: 'editou perfil de acesso', id: idDaRota, resumo: (c) => `Perfil de acesso "${c.corpo.nome}" alterado` },
  { metodo: 'DELETE', rota: '/api/perfis/:id', entidade: 'configuracao', acao: 'excluiu perfil de acesso', id: idDaRota, resumo: (c) => `Perfil de acesso #${c.params.id} excluído` },
  { metodo: 'POST', rota: '/api/perfis/:id/padrao', entidade: 'configuracao', acao: 'trocou o perfil padrão', id: idDaRota, resumo: (c) => `Perfil #${c.params.id} passou a ser o padrão dos novos usuários` },
  { metodo: 'PUT', rota: '/api/backup/agendamento', entidade: 'configuracao', acao: 'configurou o backup automático', id: () => null, resumo: (c) => (c.corpo?.ativo ? 'Backup automático configurado' : 'Backup automático desligado') },
  { metodo: 'DELETE', rota: '/api/backup/restauracao', entidade: 'configuracao', acao: 'cancelou restauração', id: () => null, resumo: () => 'Restauração de backup cancelada' },
  { metodo: 'PUT', rota: '/api/configuracoes/aparencia', entidade: 'configuracao', acao: 'alterou', id: () => null, resumo: () => 'Aparência alterada (cor, fonte e arredondamento)' },
];

/** Regras por "MÉTODO rota", para achar a regra de uma requisição em tempo constante. */
export const REGRAS_POR_ROTA = new Map(REGRAS.map((r) => [`${r.metodo} ${r.rota}`, r]));

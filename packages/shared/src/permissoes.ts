import { z } from 'zod';

/**
 * Permissões que o administrador marca em cada perfil de acesso. O administrador (perfil `admin`) tem todas, sempre.
 * Quem não é administrador só faz o que o perfil dele marca; as áreas de administração só aparecem se o perfil as liberar.
 * Ver `docs/estudo-perfis-permissoes.md`.
 */
export interface DefinicaoPermissao {
  chave: string;
  /** Grupo em que aparece na tela de perfis. */
  grupo: string;
  rotulo: string;
  descricao: string;
  /** Área de administração: fora do alcance do usuário comum, a menos que o perfil libere. */
  administrativa?: boolean;
}

export const PERMISSOES = [
  { chave: 'produtos.criar', grupo: 'Produtos', rotulo: 'Cadastrar produtos', descricao: 'Criar produtos novos, com suas unidades.' },
  {
    chave: 'produtos.editar',
    grupo: 'Produtos',
    rotulo: 'Alterar produtos',
    descricao: 'Editar o cadastro, a foto, as unidades (patrimônio, manutenção, baixa) e os ajustes de estoque.',
  },
  { chave: 'produtos.excluir', grupo: 'Produtos', rotulo: 'Excluir produtos', descricao: 'Excluir produtos que não estão em orçamento ou contrato.' },
  {
    chave: 'modelos_contrato.editar',
    grupo: 'Modelos de contrato',
    rotulo: 'Criar e alterar modelos',
    descricao: 'Criar, editar e duplicar os modelos usados para gerar contratos.',
  },
  { chave: 'modelos_contrato.excluir', grupo: 'Modelos de contrato', rotulo: 'Excluir modelos', descricao: 'Excluir modelos de contrato que não estão em uso.' },
  { chave: 'orcamentos.excluir', grupo: 'Orçamentos', rotulo: 'Excluir orçamentos arquivados', descricao: 'Excluir de vez um orçamento que já está em "Arquivados".' },
  { chave: 'contratos.excluir', grupo: 'Contratos', rotulo: 'Excluir contratos arquivados', descricao: 'Excluir de vez um contrato que já está em "Arquivados".' },
  {
    chave: 'admin.usuarios',
    grupo: 'Administração',
    rotulo: 'Gerenciar usuários',
    descricao: 'Criar, editar e redefinir a senha de usuários comuns. Nunca mexe em administradores nem em perfis.',
    administrativa: true,
  },
  {
    chave: 'admin.configuracoes',
    grupo: 'Administração',
    rotulo: 'Configurações do sistema',
    descricao: 'Dados da empresa, aparência, padrões, e-mail de recuperação, licença e atualização.',
    administrativa: true,
  },
  { chave: 'admin.dados', grupo: 'Administração', rotulo: 'Dados e backup', descricao: 'Fazer e restaurar backup, backup automático e pasta dos dados.', administrativa: true },
  { chave: 'admin.auditoria', grupo: 'Administração', rotulo: 'Ver a auditoria', descricao: 'Consultar o registro de quem fez o quê no sistema.', administrativa: true },
] as const satisfies readonly DefinicaoPermissao[];

export type Permissao = (typeof PERMISSOES)[number]['chave'];
export const CHAVES_PERMISSAO = PERMISSOES.map((p) => p.chave) as [Permissao, ...Permissao[]];

const administrativas = (valor: boolean) => PERMISSOES.filter((p) => (('administrativa' in p && p.administrativa) === true) === valor).map((p) => p.chave);
/** O que o usuário comum faz hoje (tudo fora da administração): o que "Acesso total" marca. */
export const PERMISSOES_DE_ACESSO_TOTAL: readonly Permissao[] = administrativas(false);
export const PERMISSOES_ADMINISTRATIVAS: readonly Permissao[] = administrativas(true);

/** O perfil "Usuário" que vem instalado: só cadastra produtos e exclui orçamentos arquivados (o resto o administrador libera). */
export const PERMISSOES_DO_PERFIL_PADRAO: readonly Permissao[] = ['produtos.criar', 'orcamentos.excluir'];

export const GRUPOS_DE_PERMISSAO = [...new Set(PERMISSOES.map((p) => p.grupo))];

export const temPermissao = (permissoes: readonly string[] | undefined, chave: Permissao) => permissoes?.includes(chave) === true;

export const salvarPerfilAcessoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome do perfil.').max(60, 'O nome é longo demais.'),
  descricao: z
    .string()
    .trim()
    .max(200, 'A descrição é longa demais.')
    .nullish()
    .transform((v) => (v ? v : null)),
  permissoes: z
    .array(z.enum(CHAVES_PERMISSAO, 'Permissão desconhecida.'))
    .max(CHAVES_PERMISSAO.length)
    .transform((p) => CHAVES_PERMISSAO.filter((c) => p.includes(c))),
});
export type SalvarPerfilAcessoInput = z.output<typeof salvarPerfilAcessoSchema>;

export interface PerfilAcessoDto {
  id: number;
  nome: string;
  descricao: string | null;
  /** Perfil que já vem escolhido ao criar um usuário. */
  padrao: boolean;
  permissoes: Permissao[];
  /** Quantos usuários usam este perfil. */
  usuarios: number;
}

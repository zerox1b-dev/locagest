import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/** Mesma lista de PERIODOS do pacote shared (repetida aqui para o drizzle-kit ler o schema sem o workspace). */
const PERIODOS = ['mensal', 'quinzenal', 'semanal', 'diaria', 'meia_diaria', 'hora'] as const;

/** Perfis de acesso: o administrador monta (nome e permissões) e escolhe um para cada usuário comum. */
export const perfisAcesso = sqliteTable('perfis_acesso', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull().unique(),
  descricao: text('descricao'),
  /** Perfil que já vem escolhido ao criar um usuário (um só). */
  padrao: integer('padrao', { mode: 'boolean' }).notNull().default(false),
  criadoEm: text('criado_em').notNull(),
  atualizadoEm: text('atualizado_em').notNull(),
});

/** Permissões de cada perfil (chaves em `@locagest/shared`, permissoes.ts). */
export const perfilPermissoes = sqliteTable(
  'perfil_permissoes',
  {
    perfilId: integer('perfil_id')
      .notNull()
      .references(() => perfisAcesso.id, { onDelete: 'cascade' }),
    permissao: text('permissao').notNull(),
  },
  (t) => [uniqueIndex('perfil_permissoes_unica').on(t.perfilId, t.permissao)],
);

export type PerfilAcessoRow = typeof perfisAcesso.$inferSelect;

export const usuarios = sqliteTable('usuarios', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull(),
  login: text('login').notNull().unique(),
  senhaHash: text('senha_hash').notNull(),
  perfil: text('perfil', { enum: ['admin', 'usuario'] }).notNull(),
  /** Perfil de acesso (permissões) do usuário comum; nulo para administrador, que pode tudo. */
  perfilAcessoId: integer('perfil_acesso_id').references(() => perfisAcesso.id),
  email: text('email'),
  ativo: integer('ativo', { mode: 'boolean' }).notNull().default(true),
  trocarSenha: integer('trocar_senha', { mode: 'boolean' }).notNull().default(false),
  tentativasFalhas: integer('tentativas_falhas').notNull().default(0),
  bloqueadoAte: text('bloqueado_ate'),
  ultimoAcessoEm: text('ultimo_acesso_em'),
  criadoEm: text('criado_em').notNull(),
  atualizadoEm: text('atualizado_em').notNull(),
});

export const sessoes = sqliteTable(
  'sessoes',
  {
    /** Hash SHA-256 do token do cookie; o token em si nunca é gravado. */
    id: text('id').primaryKey(),
    usuarioId: integer('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    expiraEm: text('expira_em').notNull(),
    criadoEm: text('criado_em').notNull(),
  },
  (t) => [index('sessoes_usuario_idx').on(t.usuarioId), index('sessoes_expira_idx').on(t.expiraEm)],
);

export type UsuarioRow = typeof usuarios.$inferSelect;
export type NovoUsuarioRow = typeof usuarios.$inferInsert;

export const categorias = sqliteTable('categorias', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull().unique(),
  criadoEm: text('criado_em').notNull(),
});

export const produtos = sqliteTable(
  'produtos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** Prefixo do código interno (ex.: NOT). Único; imutável depois da primeira unidade. */
    prefixo: text('prefixo').notNull().unique(),
    categoriaId: integer('categoria_id').references(() => categorias.id, { onDelete: 'set null' }),
    nome: text('nome').notNull(),
    /** Nome em minúsculas e sem acentos, para busca e ordenação. */
    nomeBusca: text('nome_busca').notNull(),
    /** Marca do fabricante (opcional); entra no nome do item nos orçamentos e contratos. */
    marca: text('marca'),
    /** Marca em minúsculas e sem acentos, para busca. */
    marcaBusca: text('marca_busca'),
    descricao: text('descricao'),
    observacoes: text('observacoes'),
    fotoCaminho: text('foto_caminho'),
    controle: text('controle', { enum: ['unidade', 'quantidade'] }).notNull(),
    patrimoniado: integer('patrimoniado', { mode: 'boolean' }).notNull().default(false),
    /** Só usado em produtos por quantidade. */
    quantidadeTotal: integer('quantidade_total').notNull().default(0),
    /** Próximo número sequencial de unidade; nunca reaproveita número já usado. */
    proximaUnidade: integer('proxima_unidade').notNull().default(1),
    ativo: integer('ativo', { mode: 'boolean' }).notNull().default(true),
    criadoEm: text('criado_em').notNull(),
    atualizadoEm: text('atualizado_em').notNull(),
  },
  (t) => [index('produtos_nome_idx').on(t.nomeBusca), index('produtos_categoria_idx').on(t.categoriaId)],
);

export const produtoPrecos = sqliteTable(
  'produto_precos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    produtoId: integer('produto_id')
      .notNull()
      .references(() => produtos.id, { onDelete: 'cascade' }),
    periodo: text('periodo', { enum: PERIODOS }).notNull(),
    valorCentavos: integer('valor_centavos').notNull(),
  },
  (t) => [uniqueIndex('produto_precos_unico').on(t.produtoId, t.periodo)],
);

export const unidades = sqliteTable(
  'unidades',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    produtoId: integer('produto_id')
      .notNull()
      .references(() => produtos.id, { onDelete: 'cascade' }),
    /** Código interno: prefixo + número (NOT01). Só para controle e busca. */
    codigo: text('codigo').notNull().unique(),
    /** Número de patrimônio da empresa (vai para o contrato). Nulo quando não há; único se preenchido. */
    patrimonio: text('patrimonio').unique(),
    estado: text('estado', { enum: ['ativo', 'manutencao', 'baixa'] }).notNull().default('ativo'),
    observacoes: text('observacoes'),
    criadoEm: text('criado_em').notNull(),
    atualizadoEm: text('atualizado_em').notNull(),
  },
  (t) => [index('unidades_produto_estado_idx').on(t.produtoId, t.estado)],
);

export const estoqueAjustes = sqliteTable(
  'estoque_ajustes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    produtoId: integer('produto_id')
      .notNull()
      .references(() => produtos.id, { onDelete: 'cascade' }),
    tipo: text('tipo', { enum: ['manutencao', 'baixa', 'ativo'] }).notNull(),
    quantidade: integer('quantidade').notNull(),
    observacoes: text('observacoes'),
    criadoPor: integer('criado_por')
      .notNull()
      .references(() => usuarios.id),
    criadoEm: text('criado_em').notNull(),
  },
  (t) => [index('estoque_ajustes_produto_idx').on(t.produtoId)],
);

export type CategoriaRow = typeof categorias.$inferSelect;
export type ProdutoRow = typeof produtos.$inferSelect;
export type UnidadeRow = typeof unidades.$inferSelect;
export type AjusteRow = typeof estoqueAjustes.$inferSelect;

export const clientes = sqliteTable(
  'clientes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tipo: text('tipo', { enum: ['PF', 'PJ'] }).notNull(),
    /** CPF (11 dígitos) ou CNPJ (14 caracteres, alfanumérico desde 2026), sem pontuação. Único. */
    documento: text('documento').notNull().unique(),
    nome: text('nome').notNull(),
    /** Nome em minúsculas e sem acentos, para busca e ordenação. */
    nomeBusca: text('nome_busca').notNull(),
    nomeFantasia: text('nome_fantasia'),
    rg: text('rg'),
    email: text('email'),
    /** Só dígitos, com DDD. */
    telefone: text('telefone'),
    cep: text('cep'),
    logradouro: text('logradouro'),
    numero: text('numero'),
    complemento: text('complemento'),
    bairro: text('bairro'),
    cidade: text('cidade'),
    uf: text('uf'),
    observacoes: text('observacoes'),
    /** Dados da Receita conferidos no cadastro (só os campos usados, não a resposta inteira). */
    situacaoCadastral: text('situacao_cadastral'),
    cnae: text('cnae'),
    dadosCnpjJson: text('dados_cnpj_json'),
    consultadoEm: text('consultado_em'),
    ativo: integer('ativo', { mode: 'boolean' }).notNull().default(true),
    criadoEm: text('criado_em').notNull(),
    atualizadoEm: text('atualizado_em').notNull(),
  },
  (t) => [index('clientes_nome_idx').on(t.nomeBusca), index('clientes_criado_idx').on(t.criadoEm)],
);

export const clienteContatos = sqliteTable(
  'cliente_contatos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    clienteId: integer('cliente_id')
      .notNull()
      .references(() => clientes.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    cargo: text('cargo'),
    telefone: text('telefone'),
    email: text('email'),
  },
  (t) => [index('cliente_contatos_cliente_idx').on(t.clienteId)],
);

export type ClienteRow = typeof clientes.$inferSelect;
export type ContatoRow = typeof clienteContatos.$inferSelect;

/** Valores de configuração do sistema (chave/valor em texto). Os padrões ficam no código. */
export const configuracoes = sqliteTable('configuracoes', {
  chave: text('chave').primaryKey(),
  valor: text('valor').notNull(),
  atualizadoEm: text('atualizado_em').notNull(),
});

/** Dados da empresa do cliente: registro único, todos os campos opcionais (instalação "crua"). */
export const empresa = sqliteTable('empresa', {
  id: integer('id').primaryKey(),
  razaoSocial: text('razao_social'),
  cnpj: text('cnpj'),
  endereco: text('endereco'),
  telefone: text('telefone'),
  email: text('email'),
  logotipoCaminho: text('logotipo_caminho'),
  /** Logotipo como marca d'água de fundo nos contratos em PDF. */
  logotipoMarcaDagua: integer('logotipo_marca_dagua', { mode: 'boolean' }).notNull().default(true),
  rodape: text('rodape'),
  /** Divisão do CNAE principal (dois dígitos), da consulta do CNPJ: escolhe o fundo da tela de login. */
  cnaeDivisao: text('cnae_divisao'),
  atualizadoEm: text('atualizado_em').notNull(),
});

/** Numeração sequencial por ano (ORC-2026 -> último número usado). */
export const sequencias = sqliteTable('sequencias', {
  chave: text('chave').primaryKey(),
  ultimo: integer('ultimo').notNull(),
});

export const orcamentos = sqliteTable(
  'orcamentos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    numero: text('numero').notNull().unique(),
    clienteId: integer('cliente_id')
      .notNull()
      .references(() => clientes.id),
    status: text('status', { enum: ['rascunho', 'gerado', 'aprovado', 'recusado', 'expirado'] }).notNull(),
    /** Datas em texto ISO "AAAA-MM-DD". */
    validadeAte: text('validade_ate').notNull(),
    inicioPrevisto: text('inicio_previsto').notNull(),
    fimPrevisto: text('fim_previsto').notNull(),
    /** Meia diária (locação de um dia): período dentro das 24 horas ("08:00" a "14:00"). */
    meiaDiariaDe: text('meia_diaria_de'),
    meiaDiariaAte: text('meia_diaria_ate'),
    observacoes: text('observacoes'),
    subtotalCentavos: integer('subtotal_centavos').notNull().default(0),
    descontoCentavos: integer('desconto_centavos').notNull().default(0),
    /** Deslocamento de entrega e retirada: somado ao total depois do desconto. */
    entregaCentavos: integer('entrega_centavos').notNull().default(0),
    totalCentavos: integer('total_centavos').notNull().default(0),
    criadoPor: integer('criado_por')
      .notNull()
      .references(() => usuarios.id),
    aprovadoEm: text('aprovado_em'),
    /** Última data (inclusive) em que a aprovação segura o estoque. */
    reservaAprovacaoAte: text('reserva_aprovacao_ate'),
    /** Liberação manual da reserva antes do prazo. */
    reservaLiberadaEm: text('reserva_liberada_em'),
    /** Arquivado: some da lista normal, sem mudar o status nem apagar nada. */
    arquivadoEm: text('arquivado_em'),
    criadoEm: text('criado_em').notNull(),
    atualizadoEm: text('atualizado_em').notNull(),
  },
  (t) => [
    index('orcamentos_cliente_idx').on(t.clienteId),
    index('orcamentos_status_idx').on(t.status),
    index('orcamentos_periodo_idx').on(t.inicioPrevisto, t.fimPrevisto),
    index('orcamentos_criado_idx').on(t.criadoEm),
  ],
);

export const orcamentoItens = sqliteTable(
  'orcamento_itens',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orcamentoId: integer('orcamento_id')
      .notNull()
      .references(() => orcamentos.id, { onDelete: 'cascade' }),
    produtoId: integer('produto_id')
      .notNull()
      .references(() => produtos.id),
    quantidade: integer('quantidade').notNull(),
    descontoCentavos: integer('desconto_centavos').notNull().default(0),
    posicao: integer('posicao').notNull().default(0),
  },
  (t) => [index('orcamento_itens_orcamento_idx').on(t.orcamentoId), index('orcamento_itens_produto_idx').on(t.produtoId)],
);

/** Composição do período de cada item (ex.: 1 mensal + 2 semanais + 1 diária), com a tabela de preços editada. */
export const orcamentoItemPeriodos = sqliteTable(
  'orcamento_item_periodos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => orcamentoItens.id, { onDelete: 'cascade' }),
    periodo: text('periodo', { enum: PERIODOS }).notNull(),
    quantidade: integer('quantidade').notNull(),
    valorUnitarioCentavos: integer('valor_unitario_centavos').notNull(),
  },
  (t) => [uniqueIndex('orcamento_item_periodos_unico').on(t.itemId, t.periodo)],
);

/** PDFs gerados ou anexados. Nunca sobrescritos: cada geração é uma nova versão. */
export const documentosGerados = sqliteTable(
  'documentos_gerados',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tipo: text('tipo', { enum: ['orcamento', 'contrato', 'contrato_assinado'] }).notNull(),
    referenciaId: integer('referencia_id').notNull(),
    versao: integer('versao').notNull(),
    caminho: text('caminho').notNull(),
    nomeOriginal: text('nome_original'),
    hash: text('hash').notNull(),
    tamanhoBytes: integer('tamanho_bytes').notNull(),
    geradoEm: text('gerado_em').notNull(),
    geradoPor: integer('gerado_por')
      .notNull()
      .references(() => usuarios.id),
  },
  (t) => [uniqueIndex('documentos_gerados_versao_unica').on(t.tipo, t.referenciaId, t.versao)],
);

export type OrcamentoRow = typeof orcamentos.$inferSelect;
export type OrcamentoItemRow = typeof orcamentoItens.$inferSelect;
export type OrcamentoItemPeriodoRow = typeof orcamentoItemPeriodos.$inferSelect;
export type DocumentoGeradoRow = typeof documentosGerados.$inferSelect;
export type EmpresaRow = typeof empresa.$inferSelect;

/** Modelos de contrato: texto com campos `{{...}}` (ver `@locagest/shared`, modelos-contrato). */
export const modelosContrato = sqliteTable(
  'modelos_contrato',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    nome: text('nome').notNull(),
    /** Nome em minúsculas e sem acentos: garante nome único sem diferenciar maiúsculas. */
    nomeBusca: text('nome_busca').notNull(),
    corpo: text('corpo').notNull(),
    ativo: integer('ativo', { mode: 'boolean' }).notNull().default(true),
    /** Modelo que vem instalado no sistema; não pode ser excluído. */
    padrao: integer('padrao', { mode: 'boolean' }).notNull().default(false),
    /** Sobe quando o texto muda. O contrato guarda um retrato do texto, então editar não altera contratos antigos. */
    versao: integer('versao').notNull().default(1),
    criadoPor: integer('criado_por').references(() => usuarios.id),
    criadoEm: text('criado_em').notNull(),
    atualizadoEm: text('atualizado_em').notNull(),
  },
  (t) => [uniqueIndex('modelos_contrato_nome_unico').on(t.nomeBusca), index('modelos_contrato_ativo_idx').on(t.ativo)],
);

export type ModeloContratoRow = typeof modelosContrato.$inferSelect;

/** Contratos de locação. Só `gerado` e `ativo` seguram estoque (ver `modulos/estoque`). */
export const contratos = sqliteTable(
  'contratos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    numero: text('numero').notNull().unique(),
    clienteId: integer('cliente_id')
      .notNull()
      .references(() => clientes.id),
    /** Orçamento aprovado de onde o contrato nasceu; vazio quando o contrato é direto. */
    orcamentoId: integer('orcamento_id').references(() => orcamentos.id),
    modeloId: integer('modelo_id').references(() => modelosContrato.id),
    /** Versão do modelo no momento em que o texto foi gravado (para avisar se o modelo mudou depois). */
    modeloVersao: integer('modelo_versao'),
    /** Retrato do texto do modelo, gravado ao gerar o PDF: editar o modelo depois não altera este contrato. */
    corpoRetrato: text('corpo_retrato'),
    status: text('status', { enum: ['rascunho', 'gerado', 'ativo', 'encerrado', 'cancelado'] }).notNull(),
    /** Datas em texto ISO "AAAA-MM-DD". O vencimento é o dia da devolução. */
    inicioEm: text('inicio_em').notNull(),
    vencimentoEm: text('vencimento_em').notNull(),
    /** Meia diária (locação de um dia): período dentro das 24 horas ("08:00" a "14:00"). */
    meiaDiariaDe: text('meia_diaria_de'),
    meiaDiariaAte: text('meia_diaria_ate'),
    subtotalCentavos: integer('subtotal_centavos').notNull().default(0),
    descontoCentavos: integer('desconto_centavos').notNull().default(0),
    /** Deslocamento de entrega e retirada: somado ao total depois do desconto. */
    entregaCentavos: integer('entrega_centavos').notNull().default(0),
    totalCentavos: integer('total_centavos').notNull().default(0),
    multaAtrasoTipo: text('multa_atraso_tipo', { enum: ['percentual', 'valor'] }),
    /** Percentual: pontos-base (50% = 5000). Valor: centavos. */
    multaAtrasoValor: integer('multa_atraso_valor'),
    /** Juros de mora ao mês, em pontos-base (2% = 200). */
    jurosMoraBp: integer('juros_mora_bp'),
    caucaoCentavos: integer('caucao_centavos'),
    caucaoCondicoes: text('caucao_condicoes'),
    /** Hora combinada para retirar o material, de hora em hora ("09:00"). */
    retiradaHora: text('retirada_hora'),
    condicoesExtras: text('condicoes_extras'),
    observacoes: text('observacoes'),
    /** Quando as condições foram revisadas e salvas no passo a passo (vazio: ainda valem os padrões sugeridos). */
    condicoesDefinidasEm: text('condicoes_definidas_em'),
    /** Arquivado: some da lista normal, sem mudar o status nem apagar nada. */
    arquivadoEm: text('arquivado_em'),
    /** Quando o passo "Cliente e testemunhas" foi confirmado (vazio: ainda não passou por ele). */
    testemunhasDefinidasEm: text('testemunhas_definidas_em'),
    criadoPor: integer('criado_por')
      .notNull()
      .references(() => usuarios.id),
    geradoEm: text('gerado_em'),
    ativadoEm: text('ativado_em'),
    ativadoVia: text('ativado_via', { enum: ['manual', 'pdf_assinado'] }),
    encerradoEm: text('encerrado_em'),
    canceladoEm: text('cancelado_em'),
    criadoEm: text('criado_em').notNull(),
    atualizadoEm: text('atualizado_em').notNull(),
  },
  (t) => [
    index('contratos_cliente_idx').on(t.clienteId),
    index('contratos_status_idx').on(t.status),
    index('contratos_periodo_idx').on(t.inicioEm, t.vencimentoEm),
    index('contratos_vencimento_idx').on(t.vencimentoEm),
    index('contratos_orcamento_idx').on(t.orcamentoId),
    index('contratos_modelo_idx').on(t.modeloId),
  ],
);

export const contratoItens = sqliteTable(
  'contrato_itens',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    contratoId: integer('contrato_id')
      .notNull()
      .references(() => contratos.id, { onDelete: 'cascade' }),
    produtoId: integer('produto_id')
      .notNull()
      .references(() => produtos.id),
    quantidade: integer('quantidade').notNull(),
    descontoCentavos: integer('desconto_centavos').notNull().default(0),
    posicao: integer('posicao').notNull().default(0),
  },
  (t) => [index('contrato_itens_contrato_idx').on(t.contratoId), index('contrato_itens_produto_idx').on(t.produtoId)],
);

/** Composição do período de cada item do contrato (mesma ideia do orçamento). */
export const contratoItemPeriodos = sqliteTable(
  'contrato_item_periodos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => contratoItens.id, { onDelete: 'cascade' }),
    periodo: text('periodo', { enum: PERIODOS }).notNull(),
    quantidade: integer('quantidade').notNull(),
    valorUnitarioCentavos: integer('valor_unitario_centavos').notNull(),
  },
  (t) => [uniqueIndex('contrato_item_periodos_unico').on(t.itemId, t.periodo)],
);

/** Unidades específicas do contrato (só produtos por unidade); o patrimônio delas vai no texto. */
export const contratoItemUnidades = sqliteTable(
  'contrato_item_unidades',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => contratoItens.id, { onDelete: 'cascade' }),
    unidadeId: integer('unidade_id')
      .notNull()
      .references(() => unidades.id),
  },
  (t) => [uniqueIndex('contrato_item_unidades_unico').on(t.itemId, t.unidadeId), index('contrato_item_unidades_unidade_idx').on(t.unidadeId)],
);

/** Renovações: novo período no mesmo contrato, mantendo o histórico. */
export const contratoRenovacoes = sqliteTable(
  'contrato_renovacoes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    contratoId: integer('contrato_id')
      .notNull()
      .references(() => contratos.id, { onDelete: 'cascade' }),
    vencimentoAnterior: text('vencimento_anterior').notNull(),
    vencimentoNovo: text('vencimento_novo').notNull(),
    valorCentavos: integer('valor_centavos').notNull().default(0),
    observacoes: text('observacoes'),
    criadoPor: integer('criado_por')
      .notNull()
      .references(() => usuarios.id),
    criadoEm: text('criado_em').notNull(),
  },
  (t) => [index('contrato_renovacoes_contrato_idx').on(t.contratoId)],
);

/** Testemunhas do contrato (até duas): nome e CPF saem no bloco de assinaturas do PDF. */
export const contratoTestemunhas = sqliteTable(
  'contrato_testemunhas',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    contratoId: integer('contrato_id')
      .notNull()
      .references(() => contratos.id, { onDelete: 'cascade' }),
    /** 1 ou 2: a ordem em que aparecem no contrato. */
    posicao: integer('posicao').notNull(),
    nome: text('nome').notNull(),
    /** Só dígitos; opcional. */
    cpf: text('cpf'),
  },
  (t) => [uniqueIndex('contrato_testemunhas_unico').on(t.contratoId, t.posicao)],
);

export type ContratoRow = typeof contratos.$inferSelect;
export type ContratoTestemunhaRow = typeof contratoTestemunhas.$inferSelect;
export type ContratoRenovacaoRow = typeof contratoRenovacoes.$inferSelect;

/** Avisos de vencimento de contratos ativos: um por marco (30, 15, 7... dias antes, e no dia), por vencimento. */
export const avisosVencimento = sqliteTable(
  'avisos_vencimento',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    contratoId: integer('contrato_id')
      .notNull()
      .references(() => contratos.id, { onDelete: 'cascade' }),
    /** Marco que gerou o aviso: quantos dias antes do vencimento (0 = no dia). */
    marcoDias: integer('marco_dias').notNull(),
    /** Vencimento do contrato quando o aviso nasceu: renovar muda o vencimento e os marcos valem de novo. */
    vencimentoConsiderado: text('vencimento_considerado').notNull(),
    /** Marco que já tinha passado quando o sistema o viu (sistema desligado): só registrado, nunca mostrado. */
    ignorado: integer('ignorado', { mode: 'boolean' }).notNull().default(false),
    criadoEm: text('criado_em').notNull(),
    lidoEm: text('lido_em'),
    lidoPor: integer('lido_por').references(() => usuarios.id),
  },
  (t) => [
    uniqueIndex('avisos_vencimento_unico').on(t.contratoId, t.marcoDias, t.vencimentoConsiderado),
    index('avisos_vencimento_lido_idx').on(t.lidoEm),
  ],
);

export type AvisoVencimentoRow = typeof avisosVencimento.$inferSelect;

/** Auditoria simples: quem criou ou alterou orçamento, contrato, usuário, modelo, empresa ou configurações, e quando. */
export const auditoria = sqliteTable(
  'auditoria',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    usuarioId: integer('usuario_id').references(() => usuarios.id),
    entidade: text('entidade', { enum: ['orcamento', 'contrato', 'usuario', 'modelo', 'empresa', 'configuracao'] }).notNull(),
    entidadeId: integer('entidade_id'),
    /** Verbo no passado: "criou", "editou", "gerou o PDF"... */
    acao: text('acao').notNull(),
    /** Frase pronta, sem dados pessoais (nunca CPF, CNPJ de cliente nem senha). */
    resumo: text('resumo').notNull(),
    em: text('em').notNull(),
  },
  (t) => [index('auditoria_em_idx').on(t.em), index('auditoria_entidade_idx').on(t.entidade, t.entidadeId)],
);

export type AuditoriaRow = typeof auditoria.$inferSelect;

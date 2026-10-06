import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const usuarios = sqliteTable('usuarios', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nome: text('nome').notNull(),
  login: text('login').notNull().unique(),
  senhaHash: text('senha_hash').notNull(),
  perfil: text('perfil', { enum: ['admin', 'usuario'] }).notNull(),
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

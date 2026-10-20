CREATE TABLE `perfil_permissoes` (
	`perfil_id` integer NOT NULL,
	`permissao` text NOT NULL,
	FOREIGN KEY (`perfil_id`) REFERENCES `perfis_acesso`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `perfil_permissoes_unica` ON `perfil_permissoes` (`perfil_id`,`permissao`);--> statement-breakpoint
CREATE TABLE `perfis_acesso` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`descricao` text,
	`padrao` integer DEFAULT false NOT NULL,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `perfis_acesso_nome_unique` ON `perfis_acesso` (`nome`);--> statement-breakpoint
ALTER TABLE `usuarios` ADD `perfil_acesso_id` integer REFERENCES perfis_acesso(id);
--> statement-breakpoint
INSERT INTO `perfis_acesso` (`nome`, `descricao`, `padrao`, `criado_em`, `atualizado_em`) VALUES ('Usuário', 'Perfil padrão dos novos usuários. O administrador ajusta o que ele pode fazer.', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
--> statement-breakpoint
INSERT INTO `perfil_permissoes` (`perfil_id`, `permissao`) SELECT `id`, 'produtos.criar' FROM `perfis_acesso` WHERE `nome` = 'Usuário';
--> statement-breakpoint
INSERT INTO `perfil_permissoes` (`perfil_id`, `permissao`) SELECT `id`, 'orcamentos.excluir' FROM `perfis_acesso` WHERE `nome` = 'Usuário';
--> statement-breakpoint
INSERT INTO `perfis_acesso` (`nome`, `descricao`, `padrao`, `criado_em`, `atualizado_em`) SELECT 'Acesso total', 'Tudo o que o usuário comum fazia antes dos perfis. Criado na atualização para os usuários que já existiam.', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE EXISTS (SELECT 1 FROM `usuarios` WHERE `perfil` = 'usuario');
--> statement-breakpoint
INSERT INTO `perfil_permissoes` (`perfil_id`, `permissao`) SELECT `id`, 'produtos.criar' FROM `perfis_acesso` WHERE `nome` = 'Acesso total';
--> statement-breakpoint
INSERT INTO `perfil_permissoes` (`perfil_id`, `permissao`) SELECT `id`, 'produtos.editar' FROM `perfis_acesso` WHERE `nome` = 'Acesso total';
--> statement-breakpoint
INSERT INTO `perfil_permissoes` (`perfil_id`, `permissao`) SELECT `id`, 'produtos.excluir' FROM `perfis_acesso` WHERE `nome` = 'Acesso total';
--> statement-breakpoint
INSERT INTO `perfil_permissoes` (`perfil_id`, `permissao`) SELECT `id`, 'modelos_contrato.editar' FROM `perfis_acesso` WHERE `nome` = 'Acesso total';
--> statement-breakpoint
INSERT INTO `perfil_permissoes` (`perfil_id`, `permissao`) SELECT `id`, 'modelos_contrato.excluir' FROM `perfis_acesso` WHERE `nome` = 'Acesso total';
--> statement-breakpoint
INSERT INTO `perfil_permissoes` (`perfil_id`, `permissao`) SELECT `id`, 'orcamentos.excluir' FROM `perfis_acesso` WHERE `nome` = 'Acesso total';
--> statement-breakpoint
INSERT INTO `perfil_permissoes` (`perfil_id`, `permissao`) SELECT `id`, 'contratos.excluir' FROM `perfis_acesso` WHERE `nome` = 'Acesso total';
--> statement-breakpoint
UPDATE `usuarios` SET `perfil_acesso_id` = (SELECT `id` FROM `perfis_acesso` WHERE `nome` = 'Acesso total') WHERE `perfil` = 'usuario';

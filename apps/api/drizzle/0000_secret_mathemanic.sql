CREATE TABLE `sessoes` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` integer NOT NULL,
	`expira_em` text NOT NULL,
	`criado_em` text NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessoes_usuario_idx` ON `sessoes` (`usuario_id`);--> statement-breakpoint
CREATE INDEX `sessoes_expira_idx` ON `sessoes` (`expira_em`);--> statement-breakpoint
CREATE TABLE `usuarios` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`login` text NOT NULL,
	`senha_hash` text NOT NULL,
	`perfil` text NOT NULL,
	`ativo` integer DEFAULT true NOT NULL,
	`trocar_senha` integer DEFAULT false NOT NULL,
	`tentativas_falhas` integer DEFAULT 0 NOT NULL,
	`bloqueado_ate` text,
	`ultimo_acesso_em` text,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuarios_login_unique` ON `usuarios` (`login`);
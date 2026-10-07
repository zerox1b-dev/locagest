CREATE TABLE `auditoria` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`usuario_id` integer,
	`entidade` text NOT NULL,
	`entidade_id` integer,
	`acao` text NOT NULL,
	`resumo` text NOT NULL,
	`em` text NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `auditoria_em_idx` ON `auditoria` (`em`);--> statement-breakpoint
CREATE INDEX `auditoria_entidade_idx` ON `auditoria` (`entidade`,`entidade_id`);
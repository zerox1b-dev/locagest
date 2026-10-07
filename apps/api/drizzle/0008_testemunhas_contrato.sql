CREATE TABLE `contrato_testemunhas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`contrato_id` integer NOT NULL,
	`posicao` integer NOT NULL,
	`nome` text NOT NULL,
	`cpf` text,
	FOREIGN KEY (`contrato_id`) REFERENCES `contratos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contrato_testemunhas_unico` ON `contrato_testemunhas` (`contrato_id`,`posicao`);--> statement-breakpoint
ALTER TABLE `contratos` ADD `testemunhas_definidas_em` text;
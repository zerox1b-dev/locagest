CREATE TABLE `avisos_vencimento` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`contrato_id` integer NOT NULL,
	`marco_dias` integer NOT NULL,
	`vencimento_considerado` text NOT NULL,
	`ignorado` integer DEFAULT false NOT NULL,
	`criado_em` text NOT NULL,
	`lido_em` text,
	`lido_por` integer,
	FOREIGN KEY (`contrato_id`) REFERENCES `contratos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lido_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `avisos_vencimento_unico` ON `avisos_vencimento` (`contrato_id`,`marco_dias`,`vencimento_considerado`);--> statement-breakpoint
CREATE INDEX `avisos_vencimento_lido_idx` ON `avisos_vencimento` (`lido_em`);
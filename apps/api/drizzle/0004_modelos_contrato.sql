CREATE TABLE `modelos_contrato` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`nome_busca` text NOT NULL,
	`corpo` text NOT NULL,
	`ativo` integer DEFAULT true NOT NULL,
	`padrao` integer DEFAULT false NOT NULL,
	`versao` integer DEFAULT 1 NOT NULL,
	`criado_por` integer,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL,
	FOREIGN KEY (`criado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `modelos_contrato_nome_unico` ON `modelos_contrato` (`nome_busca`);--> statement-breakpoint
CREATE INDEX `modelos_contrato_ativo_idx` ON `modelos_contrato` (`ativo`);
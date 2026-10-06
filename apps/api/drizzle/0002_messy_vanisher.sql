CREATE TABLE `cliente_contatos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`cliente_id` integer NOT NULL,
	`nome` text NOT NULL,
	`cargo` text,
	`telefone` text,
	`email` text,
	FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `cliente_contatos_cliente_idx` ON `cliente_contatos` (`cliente_id`);--> statement-breakpoint
CREATE TABLE `clientes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tipo` text NOT NULL,
	`documento` text NOT NULL,
	`nome` text NOT NULL,
	`nome_busca` text NOT NULL,
	`nome_fantasia` text,
	`rg` text,
	`email` text,
	`telefone` text,
	`cep` text,
	`logradouro` text,
	`numero` text,
	`complemento` text,
	`bairro` text,
	`cidade` text,
	`uf` text,
	`observacoes` text,
	`situacao_cadastral` text,
	`cnae` text,
	`dados_cnpj_json` text,
	`consultado_em` text,
	`ativo` integer DEFAULT true NOT NULL,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `clientes_documento_unique` ON `clientes` (`documento`);--> statement-breakpoint
CREATE INDEX `clientes_nome_idx` ON `clientes` (`nome_busca`);--> statement-breakpoint
CREATE INDEX `clientes_criado_idx` ON `clientes` (`criado_em`);
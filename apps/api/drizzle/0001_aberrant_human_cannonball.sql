CREATE TABLE `categorias` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`criado_em` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categorias_nome_unique` ON `categorias` (`nome`);--> statement-breakpoint
CREATE TABLE `estoque_ajustes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`produto_id` integer NOT NULL,
	`tipo` text NOT NULL,
	`quantidade` integer NOT NULL,
	`observacoes` text,
	`criado_por` integer NOT NULL,
	`criado_em` text NOT NULL,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`criado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `estoque_ajustes_produto_idx` ON `estoque_ajustes` (`produto_id`);--> statement-breakpoint
CREATE TABLE `produto_precos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`produto_id` integer NOT NULL,
	`periodo` text NOT NULL,
	`valor_centavos` integer NOT NULL,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `produto_precos_unico` ON `produto_precos` (`produto_id`,`periodo`);--> statement-breakpoint
CREATE TABLE `produtos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`prefixo` text NOT NULL,
	`categoria_id` integer,
	`nome` text NOT NULL,
	`nome_busca` text NOT NULL,
	`descricao` text,
	`observacoes` text,
	`foto_caminho` text,
	`controle` text NOT NULL,
	`patrimoniado` integer DEFAULT false NOT NULL,
	`quantidade_total` integer DEFAULT 0 NOT NULL,
	`proxima_unidade` integer DEFAULT 1 NOT NULL,
	`ativo` integer DEFAULT true NOT NULL,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL,
	FOREIGN KEY (`categoria_id`) REFERENCES `categorias`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `produtos_prefixo_unique` ON `produtos` (`prefixo`);--> statement-breakpoint
CREATE INDEX `produtos_nome_idx` ON `produtos` (`nome_busca`);--> statement-breakpoint
CREATE INDEX `produtos_categoria_idx` ON `produtos` (`categoria_id`);--> statement-breakpoint
CREATE TABLE `unidades` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`produto_id` integer NOT NULL,
	`codigo` text NOT NULL,
	`patrimonio` text,
	`estado` text DEFAULT 'ativo' NOT NULL,
	`observacoes` text,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unidades_codigo_unique` ON `unidades` (`codigo`);--> statement-breakpoint
CREATE UNIQUE INDEX `unidades_patrimonio_unique` ON `unidades` (`patrimonio`);--> statement-breakpoint
CREATE INDEX `unidades_produto_estado_idx` ON `unidades` (`produto_id`,`estado`);
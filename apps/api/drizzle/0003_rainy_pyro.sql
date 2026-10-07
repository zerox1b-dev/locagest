CREATE TABLE `configuracoes` (
	`chave` text PRIMARY KEY NOT NULL,
	`valor` text NOT NULL,
	`atualizado_em` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `documentos_gerados` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tipo` text NOT NULL,
	`referencia_id` integer NOT NULL,
	`versao` integer NOT NULL,
	`caminho` text NOT NULL,
	`nome_original` text,
	`hash` text NOT NULL,
	`tamanho_bytes` integer NOT NULL,
	`gerado_em` text NOT NULL,
	`gerado_por` integer NOT NULL,
	FOREIGN KEY (`gerado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `documentos_gerados_versao_unica` ON `documentos_gerados` (`tipo`,`referencia_id`,`versao`);--> statement-breakpoint
CREATE TABLE `empresa` (
	`id` integer PRIMARY KEY NOT NULL,
	`razao_social` text,
	`cnpj` text,
	`endereco` text,
	`telefone` text,
	`email` text,
	`logotipo_caminho` text,
	`rodape` text,
	`atualizado_em` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `orcamento_item_periodos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`periodo` text NOT NULL,
	`quantidade` integer NOT NULL,
	`valor_unitario_centavos` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `orcamento_itens`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orcamento_item_periodos_unico` ON `orcamento_item_periodos` (`item_id`,`periodo`);--> statement-breakpoint
CREATE TABLE `orcamento_itens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`orcamento_id` integer NOT NULL,
	`produto_id` integer NOT NULL,
	`quantidade` integer NOT NULL,
	`desconto_centavos` integer DEFAULT 0 NOT NULL,
	`posicao` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`orcamento_id`) REFERENCES `orcamentos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `orcamento_itens_orcamento_idx` ON `orcamento_itens` (`orcamento_id`);--> statement-breakpoint
CREATE INDEX `orcamento_itens_produto_idx` ON `orcamento_itens` (`produto_id`);--> statement-breakpoint
CREATE TABLE `orcamentos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`numero` text NOT NULL,
	`cliente_id` integer NOT NULL,
	`status` text NOT NULL,
	`validade_ate` text NOT NULL,
	`inicio_previsto` text NOT NULL,
	`fim_previsto` text NOT NULL,
	`observacoes` text,
	`subtotal_centavos` integer DEFAULT 0 NOT NULL,
	`desconto_centavos` integer DEFAULT 0 NOT NULL,
	`total_centavos` integer DEFAULT 0 NOT NULL,
	`criado_por` integer NOT NULL,
	`aprovado_em` text,
	`reserva_aprovacao_ate` text,
	`reserva_liberada_em` text,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL,
	FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`criado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orcamentos_numero_unique` ON `orcamentos` (`numero`);--> statement-breakpoint
CREATE INDEX `orcamentos_cliente_idx` ON `orcamentos` (`cliente_id`);--> statement-breakpoint
CREATE INDEX `orcamentos_status_idx` ON `orcamentos` (`status`);--> statement-breakpoint
CREATE INDEX `orcamentos_periodo_idx` ON `orcamentos` (`inicio_previsto`,`fim_previsto`);--> statement-breakpoint
CREATE INDEX `orcamentos_criado_idx` ON `orcamentos` (`criado_em`);--> statement-breakpoint
CREATE TABLE `sequencias` (
	`chave` text PRIMARY KEY NOT NULL,
	`ultimo` integer NOT NULL
);

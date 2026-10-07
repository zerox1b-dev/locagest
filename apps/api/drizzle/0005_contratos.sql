CREATE TABLE `contrato_item_periodos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`periodo` text NOT NULL,
	`quantidade` integer NOT NULL,
	`valor_unitario_centavos` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `contrato_itens`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contrato_item_periodos_unico` ON `contrato_item_periodos` (`item_id`,`periodo`);--> statement-breakpoint
CREATE TABLE `contrato_item_unidades` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`unidade_id` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `contrato_itens`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`unidade_id`) REFERENCES `unidades`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contrato_item_unidades_unico` ON `contrato_item_unidades` (`item_id`,`unidade_id`);--> statement-breakpoint
CREATE INDEX `contrato_item_unidades_unidade_idx` ON `contrato_item_unidades` (`unidade_id`);--> statement-breakpoint
CREATE TABLE `contrato_itens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`contrato_id` integer NOT NULL,
	`produto_id` integer NOT NULL,
	`quantidade` integer NOT NULL,
	`desconto_centavos` integer DEFAULT 0 NOT NULL,
	`posicao` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`contrato_id`) REFERENCES `contratos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `contrato_itens_contrato_idx` ON `contrato_itens` (`contrato_id`);--> statement-breakpoint
CREATE INDEX `contrato_itens_produto_idx` ON `contrato_itens` (`produto_id`);--> statement-breakpoint
CREATE TABLE `contrato_renovacoes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`contrato_id` integer NOT NULL,
	`vencimento_anterior` text NOT NULL,
	`vencimento_novo` text NOT NULL,
	`valor_centavos` integer DEFAULT 0 NOT NULL,
	`observacoes` text,
	`criado_por` integer NOT NULL,
	`criado_em` text NOT NULL,
	FOREIGN KEY (`contrato_id`) REFERENCES `contratos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`criado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `contrato_renovacoes_contrato_idx` ON `contrato_renovacoes` (`contrato_id`);--> statement-breakpoint
CREATE TABLE `contratos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`numero` text NOT NULL,
	`cliente_id` integer NOT NULL,
	`orcamento_id` integer,
	`modelo_id` integer,
	`modelo_versao` integer,
	`corpo_retrato` text,
	`status` text NOT NULL,
	`inicio_em` text NOT NULL,
	`vencimento_em` text NOT NULL,
	`subtotal_centavos` integer DEFAULT 0 NOT NULL,
	`desconto_centavos` integer DEFAULT 0 NOT NULL,
	`total_centavos` integer DEFAULT 0 NOT NULL,
	`multa_atraso_tipo` text,
	`multa_atraso_valor` integer,
	`juros_mora_bp` integer,
	`caucao_centavos` integer,
	`caucao_condicoes` text,
	`condicoes_extras` text,
	`observacoes` text,
	`condicoes_definidas_em` text,
	`criado_por` integer NOT NULL,
	`gerado_em` text,
	`ativado_em` text,
	`ativado_via` text,
	`encerrado_em` text,
	`cancelado_em` text,
	`criado_em` text NOT NULL,
	`atualizado_em` text NOT NULL,
	FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`orcamento_id`) REFERENCES `orcamentos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`modelo_id`) REFERENCES `modelos_contrato`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`criado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contratos_numero_unique` ON `contratos` (`numero`);--> statement-breakpoint
CREATE INDEX `contratos_cliente_idx` ON `contratos` (`cliente_id`);--> statement-breakpoint
CREATE INDEX `contratos_status_idx` ON `contratos` (`status`);--> statement-breakpoint
CREATE INDEX `contratos_periodo_idx` ON `contratos` (`inicio_em`,`vencimento_em`);--> statement-breakpoint
CREATE INDEX `contratos_vencimento_idx` ON `contratos` (`vencimento_em`);--> statement-breakpoint
CREATE INDEX `contratos_orcamento_idx` ON `contratos` (`orcamento_id`);--> statement-breakpoint
CREATE INDEX `contratos_modelo_idx` ON `contratos` (`modelo_id`);
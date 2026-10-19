ALTER TABLE `orcamentos` ADD `tem_entrega` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `orcamentos` ADD `entrega_centavos` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `orcamentos` ADD `entrega_endereco` text;
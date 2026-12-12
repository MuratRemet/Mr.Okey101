CREATE TABLE `tournament_entries` (
	`id` varchar(36) NOT NULL,
	`tournament_id` varchar(36) NOT NULL,
	`name` varchar(60) NOT NULL,
	`players` json NOT NULL,
	`user_id` varchar(36),
	`status` enum('active','withdrawn') NOT NULL DEFAULT 'active',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tournament_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tournament_matches` (
	`id` varchar(36) NOT NULL,
	`tournament_id` varchar(36) NOT NULL,
	`round` int NOT NULL,
	`position` int NOT NULL,
	`entry_a` varchar(36),
	`entry_b` varchar(36),
	`score_a` int,
	`score_b` int,
	`winner` varchar(36),
	`status` enum('pending','done','bye') NOT NULL DEFAULT 'pending',
	`table_label` varchar(20),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tournament_matches_id` PRIMARY KEY(`id`),
	CONSTRAINT `tournament_matches_slot_uq` UNIQUE(`tournament_id`,`round`,`position`)
);
--> statement-breakpoint
CREATE TABLE `tournaments` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`format` enum('knockout','league') NOT NULL,
	`team_size` int NOT NULL DEFAULT 2,
	`status` enum('draft','open','running','finished','cancelled') NOT NULL DEFAULT 'draft',
	`starts_at` datetime(3),
	`max_entries` int NOT NULL DEFAULT 16,
	`info` varchar(500),
	`settings` json,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tournaments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `tournament_entries` ADD CONSTRAINT `tournament_entries_tournament_id_tournaments_id_fk` FOREIGN KEY (`tournament_id`) REFERENCES `tournaments`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tournament_entries` ADD CONSTRAINT `tournament_entries_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tournament_matches` ADD CONSTRAINT `tournament_matches_tournament_id_tournaments_id_fk` FOREIGN KEY (`tournament_id`) REFERENCES `tournaments`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tournament_matches` ADD CONSTRAINT `tournament_matches_entry_a_tournament_entries_id_fk` FOREIGN KEY (`entry_a`) REFERENCES `tournament_entries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tournament_matches` ADD CONSTRAINT `tournament_matches_entry_b_tournament_entries_id_fk` FOREIGN KEY (`entry_b`) REFERENCES `tournament_entries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tournament_matches` ADD CONSTRAINT `tournament_matches_winner_tournament_entries_id_fk` FOREIGN KEY (`winner`) REFERENCES `tournament_entries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tournaments` ADD CONSTRAINT `tournaments_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tournaments` ADD CONSTRAINT `tournaments_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `tournament_entries_t_idx` ON `tournament_entries` (`tournament_id`);--> statement-breakpoint
CREATE INDEX `tournament_entries_user_idx` ON `tournament_entries` (`user_id`);--> statement-breakpoint
CREATE INDEX `tournaments_business_idx` ON `tournaments` (`business_id`,`created_at`);
CREATE TABLE `reservations` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`table_id` varchar(36),
	`user_id` varchar(36),
	`name` varchar(60) NOT NULL,
	`phone` varchar(30),
	`party_size` int NOT NULL,
	`start_at` datetime(3) NOT NULL,
	`end_at` datetime(3) NOT NULL,
	`status` enum('requested','confirmed','declined','cancelled','no_show','seated') NOT NULL,
	`source` enum('online','staff') NOT NULL,
	`note` varchar(200),
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `reservations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `reservations` ADD CONSTRAINT `reservations_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reservations` ADD CONSTRAINT `reservations_table_id_venue_tables_id_fk` FOREIGN KEY (`table_id`) REFERENCES `venue_tables`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reservations` ADD CONSTRAINT `reservations_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reservations` ADD CONSTRAINT `reservations_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `reservations_business_time_idx` ON `reservations` (`business_id`,`start_at`);--> statement-breakpoint
CREATE INDEX `reservations_table_time_idx` ON `reservations` (`table_id`,`start_at`);--> statement-breakpoint
CREATE INDEX `reservations_user_idx` ON `reservations` (`user_id`);
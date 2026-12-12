CREATE TABLE `vision_samples` (
	`id` varchar(36) NOT NULL,
	`created_by` varchar(36) NOT NULL,
	`image` longtext NOT NULL,
	`width` int NOT NULL,
	`height` int NOT NULL,
	`labels` json NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `vision_samples_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `vision_samples` ADD CONSTRAINT `vision_samples_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `vision_samples_created_idx` ON `vision_samples` (`created_at`);
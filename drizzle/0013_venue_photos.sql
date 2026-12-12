CREATE TABLE `venue_photos` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`kind` enum('logo','photo') NOT NULL,
	`mime` varchar(20) NOT NULL,
	`width` int NOT NULL,
	`height` int NOT NULL,
	`bytes` int NOT NULL,
	`data` mediumblob NOT NULL,
	`sort` int NOT NULL DEFAULT 0,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `venue_photos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `venue_photos` ADD CONSTRAINT `venue_photos_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `venue_photos` ADD CONSTRAINT `venue_photos_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `venue_photos_business_idx` ON `venue_photos` (`business_id`,`kind`,`sort`);
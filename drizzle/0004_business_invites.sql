CREATE TABLE `business_invites` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`email` varchar(254) NOT NULL,
	`role` enum('owner','manager','service','kitchen','cashier','tournament') NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`invited_by` varchar(36) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`accepted_at` datetime(3),
	`accepted_by` varchar(36),
	`revoked_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_invites_id` PRIMARY KEY(`id`),
	CONSTRAINT `business_invites_hash_uq` UNIQUE(`token_hash`)
);
--> statement-breakpoint
ALTER TABLE `business_invites` ADD CONSTRAINT `business_invites_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `business_invites` ADD CONSTRAINT `business_invites_invited_by_users_id_fk` FOREIGN KEY (`invited_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `business_invites` ADD CONSTRAINT `business_invites_accepted_by_users_id_fk` FOREIGN KEY (`accepted_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `business_invites_business_idx` ON `business_invites` (`business_id`);
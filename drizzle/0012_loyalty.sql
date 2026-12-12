CREATE TABLE `loyalty_ledger` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`points` int NOT NULL,
	`reason` enum('game','win','order','tournament','redeem','adjust') NOT NULL,
	`ref_id` varchar(36),
	`note` varchar(120),
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `loyalty_ledger_id` PRIMARY KEY(`id`),
	CONSTRAINT `loyalty_ledger_earn_uq` UNIQUE(`business_id`,`user_id`,`reason`,`ref_id`)
);
--> statement-breakpoint
CREATE TABLE `loyalty_rewards` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`points_cost` int NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `loyalty_rewards_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `loyalty_ledger` ADD CONSTRAINT `loyalty_ledger_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `loyalty_ledger` ADD CONSTRAINT `loyalty_ledger_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `loyalty_ledger` ADD CONSTRAINT `loyalty_ledger_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `loyalty_rewards` ADD CONSTRAINT `loyalty_rewards_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `loyalty_ledger_user_idx` ON `loyalty_ledger` (`business_id`,`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `loyalty_rewards_business_idx` ON `loyalty_rewards` (`business_id`);
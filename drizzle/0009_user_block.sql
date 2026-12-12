ALTER TABLE `users` ADD `blocked_at` datetime(3);--> statement-breakpoint
ALTER TABLE `users` ADD `blocked_reason` varchar(200);
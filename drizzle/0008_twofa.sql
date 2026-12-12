ALTER TABLE `user_sessions` ADD `mfa_at` datetime(3);--> statement-breakpoint
ALTER TABLE `users` ADD `totp_secret` varchar(200);--> statement-breakpoint
ALTER TABLE `users` ADD `totp_enabled_at` datetime(3);--> statement-breakpoint
ALTER TABLE `users` ADD `totp_last_step` int;--> statement-breakpoint
ALTER TABLE `users` ADD `totp_recovery` json;
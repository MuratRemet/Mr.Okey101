ALTER TABLE `takeover_requests` MODIFY COLUMN `requested_by` varchar(36);--> statement-breakpoint
ALTER TABLE `session_participants` ADD `guest_token_hash` varchar(64);--> statement-breakpoint
ALTER TABLE `session_participants` ADD `display_name` varchar(40) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `session_participants` ADD `last_seen_at` datetime(3);--> statement-breakpoint
ALTER TABLE `takeover_requests` ADD `requester_guest_hash` varchar(64);--> statement-breakpoint
ALTER TABLE `takeover_requests` ADD `requester_name` varchar(40) DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `session_participants_guest_idx` ON `session_participants` (`guest_token_hash`);
CREATE TABLE `audit_logs` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36),
	`actor_user_id` varchar(36),
	`action` varchar(64) NOT NULL,
	`entity_type` varchar(40) NOT NULL,
	`entity_id` varchar(36),
	`reason` text,
	`data` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `business_members` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`role` enum('owner','manager','service','kitchen','cashier','tournament') NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `business_members_uq` UNIQUE(`business_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `businesses` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`country` varchar(2) NOT NULL DEFAULT 'NL',
	`currency` varchar(3) NOT NULL DEFAULT 'EUR',
	`default_locale` varchar(5) NOT NULL DEFAULT 'nl',
	`timezone` varchar(64) NOT NULL DEFAULT 'Europe/Amsterdam',
	`settings` json,
	`status` enum('active','suspended') NOT NULL DEFAULT 'active',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `businesses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `game_hands` (
	`id` varchar(36) NOT NULL,
	`game_session_id` varchar(36) NOT NULL,
	`match_no` int NOT NULL,
	`hand_no` int NOT NULL,
	`input` json NOT NULL,
	`result` json NOT NULL,
	`revision` int NOT NULL DEFAULT 1,
	`entered_by` varchar(36) NOT NULL,
	`confirmed_by` varchar(36),
	`confirmed_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `game_hands_id` PRIMARY KEY(`id`),
	CONSTRAINT `game_hands_uq` UNIQUE(`game_session_id`,`match_no`,`hand_no`)
);
--> statement-breakpoint
CREATE TABLE `game_players` (
	`id` varchar(36) NOT NULL,
	`game_session_id` varchar(36) NOT NULL,
	`participant_id` varchar(36) NOT NULL,
	`team_id` varchar(8) NOT NULL,
	`seat` int NOT NULL,
	CONSTRAINT `game_players_id` PRIMARY KEY(`id`),
	CONSTRAINT `game_players_seat_uq` UNIQUE(`game_session_id`,`seat`)
);
--> statement-breakpoint
CREATE TABLE `game_results` (
	`id` varchar(36) NOT NULL,
	`game_session_id` varchar(36) NOT NULL,
	`winner_team_id` varchar(8),
	`totals` json NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `game_results_id` PRIMARY KEY(`id`),
	CONSTRAINT `game_results_game_session_id_unique` UNIQUE(`game_session_id`)
);
--> statement-breakpoint
CREATE TABLE `game_sessions` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`table_session_id` varchar(36) NOT NULL,
	`game_type` enum('okey','okey101') NOT NULL,
	`mode` enum('solo','teams') NOT NULL,
	`rule_set_id` varchar(64) NOT NULL,
	`rule_set_version` int NOT NULL,
	`rules` json NOT NULL,
	`status` enum('active','finished','abandoned') NOT NULL DEFAULT 'active',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`ended_at` datetime(3),
	CONSTRAINT `game_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `hand_revisions` (
	`id` varchar(36) NOT NULL,
	`game_hand_id` varchar(36) NOT NULL,
	`revision` int NOT NULL,
	`input` json NOT NULL,
	`changed_by` varchar(36) NOT NULL,
	`reason` varchar(200),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `hand_revisions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `locations` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`address` varchar(200),
	`city` varchar(80),
	`country` varchar(2) NOT NULL DEFAULT 'NL',
	`timezone` varchar(64) NOT NULL DEFAULT 'Europe/Amsterdam',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`archived_at` datetime(3),
	CONSTRAINT `locations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `session_participants` (
	`id` varchar(36) NOT NULL,
	`table_session_id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`guest_name` varchar(40),
	`status` enum('pending','accepted','rejected','left') NOT NULL DEFAULT 'pending',
	`team` varchar(8),
	`seat` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`decided_at` datetime(3),
	`decided_by` varchar(36),
	CONSTRAINT `session_participants_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `table_qr_codes` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`table_id` varchar(36) NOT NULL,
	`code` varchar(32) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`revoked_at` datetime(3),
	`revoked_by` varchar(36),
	CONSTRAINT `table_qr_codes_id` PRIMARY KEY(`id`),
	CONSTRAINT `table_qr_codes_code_uq` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `table_sessions` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`table_id` varchar(36) NOT NULL,
	`status` enum('waiting','playing','ended','taken_over','released','expired') NOT NULL DEFAULT 'waiting',
	`host_participant_id` varchar(36),
	`started_at` datetime(3),
	`ended_at` datetime(3),
	`last_activity_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`end_reason` varchar(200),
	`ended_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `table_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `takeover_requests` (
	`id` varchar(36) NOT NULL,
	`table_session_id` varchar(36) NOT NULL,
	`requested_by` varchar(36) NOT NULL,
	`status` enum('open','still_playing','approved','staff_decided','expired') NOT NULL DEFAULT 'open',
	`respond_by` datetime(3) NOT NULL,
	`resolved_at` datetime(3),
	`resolved_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `takeover_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_sessions` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`user_agent` varchar(255),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `user_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_sessions_token_uq` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`email` varchar(254) NOT NULL,
	`email_verified_at` datetime(3),
	`password_hash` varchar(255) NOT NULL,
	`display_name` varchar(60) NOT NULL,
	`locale` varchar(5) NOT NULL DEFAULT 'nl',
	`avatar_url` varchar(500),
	`is_platform_admin` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` datetime(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_uq` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `venue_tables` (
	`id` varchar(36) NOT NULL,
	`business_id` varchar(36) NOT NULL,
	`location_id` varchar(36) NOT NULL,
	`label` varchar(20) NOT NULL,
	`seats` int NOT NULL DEFAULT 4,
	`blocked` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`archived_at` datetime(3),
	CONSTRAINT `venue_tables_id` PRIMARY KEY(`id`),
	CONSTRAINT `venue_tables_label_uq` UNIQUE(`location_id`,`label`)
);
--> statement-breakpoint
ALTER TABLE `business_members` ADD CONSTRAINT `business_members_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `business_members` ADD CONSTRAINT `business_members_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `game_hands` ADD CONSTRAINT `game_hands_game_session_id_game_sessions_id_fk` FOREIGN KEY (`game_session_id`) REFERENCES `game_sessions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `game_players` ADD CONSTRAINT `game_players_game_session_id_game_sessions_id_fk` FOREIGN KEY (`game_session_id`) REFERENCES `game_sessions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `game_players` ADD CONSTRAINT `game_players_participant_id_session_participants_id_fk` FOREIGN KEY (`participant_id`) REFERENCES `session_participants`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `game_results` ADD CONSTRAINT `game_results_game_session_id_game_sessions_id_fk` FOREIGN KEY (`game_session_id`) REFERENCES `game_sessions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `game_sessions` ADD CONSTRAINT `game_sessions_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `game_sessions` ADD CONSTRAINT `game_sessions_table_session_id_table_sessions_id_fk` FOREIGN KEY (`table_session_id`) REFERENCES `table_sessions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hand_revisions` ADD CONSTRAINT `hand_revisions_game_hand_id_game_hands_id_fk` FOREIGN KEY (`game_hand_id`) REFERENCES `game_hands`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `locations` ADD CONSTRAINT `locations_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `session_participants` ADD CONSTRAINT `session_participants_table_session_id_table_sessions_id_fk` FOREIGN KEY (`table_session_id`) REFERENCES `table_sessions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `session_participants` ADD CONSTRAINT `session_participants_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `table_qr_codes` ADD CONSTRAINT `table_qr_codes_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `table_qr_codes` ADD CONSTRAINT `table_qr_codes_table_id_venue_tables_id_fk` FOREIGN KEY (`table_id`) REFERENCES `venue_tables`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `table_qr_codes` ADD CONSTRAINT `table_qr_codes_revoked_by_users_id_fk` FOREIGN KEY (`revoked_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `table_sessions` ADD CONSTRAINT `table_sessions_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `table_sessions` ADD CONSTRAINT `table_sessions_table_id_venue_tables_id_fk` FOREIGN KEY (`table_id`) REFERENCES `venue_tables`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `table_sessions` ADD CONSTRAINT `table_sessions_ended_by_users_id_fk` FOREIGN KEY (`ended_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `takeover_requests` ADD CONSTRAINT `takeover_requests_table_session_id_table_sessions_id_fk` FOREIGN KEY (`table_session_id`) REFERENCES `table_sessions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `takeover_requests` ADD CONSTRAINT `takeover_requests_requested_by_users_id_fk` FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_sessions` ADD CONSTRAINT `user_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `venue_tables` ADD CONSTRAINT `venue_tables_business_id_businesses_id_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `venue_tables` ADD CONSTRAINT `venue_tables_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `audit_logs_business_idx` ON `audit_logs` (`business_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_entity_idx` ON `audit_logs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `business_members_user_idx` ON `business_members` (`user_id`);--> statement-breakpoint
CREATE INDEX `game_sessions_table_session_idx` ON `game_sessions` (`table_session_id`);--> statement-breakpoint
CREATE INDEX `game_sessions_business_idx` ON `game_sessions` (`business_id`);--> statement-breakpoint
CREATE INDEX `hand_revisions_hand_idx` ON `hand_revisions` (`game_hand_id`);--> statement-breakpoint
CREATE INDEX `locations_business_idx` ON `locations` (`business_id`);--> statement-breakpoint
CREATE INDEX `session_participants_session_idx` ON `session_participants` (`table_session_id`);--> statement-breakpoint
CREATE INDEX `session_participants_user_idx` ON `session_participants` (`user_id`);--> statement-breakpoint
CREATE INDEX `table_qr_codes_table_idx` ON `table_qr_codes` (`table_id`);--> statement-breakpoint
CREATE INDEX `table_sessions_table_status_idx` ON `table_sessions` (`table_id`,`status`);--> statement-breakpoint
CREATE INDEX `table_sessions_business_idx` ON `table_sessions` (`business_id`);--> statement-breakpoint
CREATE INDEX `takeover_requests_session_idx` ON `takeover_requests` (`table_session_id`);--> statement-breakpoint
CREATE INDEX `user_sessions_user_idx` ON `user_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `venue_tables_location_idx` ON `venue_tables` (`location_id`);
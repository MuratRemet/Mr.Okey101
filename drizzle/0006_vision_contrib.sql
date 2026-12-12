ALTER TABLE `vision_samples` MODIFY COLUMN `created_by` varchar(36);--> statement-breakpoint
ALTER TABLE `vision_samples` ADD `status` enum('approved','pending') DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE `vision_samples` ADD `source` varchar(16) DEFAULT 'admin' NOT NULL;
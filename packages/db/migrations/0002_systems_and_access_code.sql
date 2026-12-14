ALTER TYPE "public"."auth_provider" ADD VALUE 'accessCode';--> statement-breakpoint
ALTER TYPE "public"."oracle_event_kind" ADD VALUE 'systemRoll';--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "ruleset" text DEFAULT 'generic' NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "system_state" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "player_characters" ADD COLUMN "player_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "player_characters" ADD COLUMN "sheet" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "player_characters" ADD COLUMN "sort_order" integer DEFAULT 0 NOT NULL;
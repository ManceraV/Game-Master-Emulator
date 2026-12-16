ALTER TYPE "public"."oracle_event_kind" ADD VALUE 'trackUpdate';--> statement-breakpoint
ALTER TABLE "adventures" ADD COLUMN "advanced" jsonb DEFAULT '{}'::jsonb NOT NULL;
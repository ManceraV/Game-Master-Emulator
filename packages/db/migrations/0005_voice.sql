ALTER TYPE "public"."oracle_event_kind" ADD VALUE 'narration';--> statement-breakpoint
CREATE TABLE "narration_audio" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"voice_id" text NOT NULL,
	"mime" text NOT NULL,
	"audio" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voice_usage" (
	"month" text PRIMARY KEY NOT NULL,
	"credits" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "narration_audio" ADD CONSTRAINT "narration_audio_event_id_oracle_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."oracle_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "narration_audio_created_at_index" ON "narration_audio" USING btree ("created_at");
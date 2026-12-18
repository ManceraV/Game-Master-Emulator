CREATE TABLE "gm_web_campaigns" (
	"campaign_id" uuid PRIMARY KEY NOT NULL,
	"enabled_by" uuid,
	"enabled_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gm_web_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adventure_id" uuid NOT NULL,
	"seq" integer,
	"role" text NOT NULL,
	"kind" text NOT NULL,
	"state" text DEFAULT 'sent' NOT NULL,
	"author_id" uuid,
	"text" text,
	"content" jsonb,
	"turn_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gm_web_messages_adventureId_seq_unique" UNIQUE("adventure_id","seq")
);
--> statement-breakpoint
CREATE TABLE "gm_web_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adventure_id" uuid NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"detail" text,
	"activity" text,
	"api_calls" integer DEFAULT 0 NOT NULL,
	"tool_calls" integer DEFAULT 0 NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"cache_write_tokens" integer DEFAULT 0 NOT NULL,
	"cost_micros" integer DEFAULT 0 NOT NULL,
	"first_seq" integer,
	"last_seq" integer,
	"requested_by" uuid,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gm_web_usage" (
	"month" text PRIMARY KEY NOT NULL,
	"cost_micros" integer DEFAULT 0 NOT NULL,
	"api_calls" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gm_web_campaigns" ADD CONSTRAINT "gm_web_campaigns_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gm_web_campaigns" ADD CONSTRAINT "gm_web_campaigns_enabled_by_users_id_fk" FOREIGN KEY ("enabled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gm_web_messages" ADD CONSTRAINT "gm_web_messages_adventure_id_adventures_id_fk" FOREIGN KEY ("adventure_id") REFERENCES "public"."adventures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gm_web_messages" ADD CONSTRAINT "gm_web_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gm_web_messages" ADD CONSTRAINT "gm_web_messages_turn_id_gm_web_turns_id_fk" FOREIGN KEY ("turn_id") REFERENCES "public"."gm_web_turns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gm_web_turns" ADD CONSTRAINT "gm_web_turns_adventure_id_adventures_id_fk" FOREIGN KEY ("adventure_id") REFERENCES "public"."adventures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gm_web_turns" ADD CONSTRAINT "gm_web_turns_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gm_web_messages_adventure_id_created_at_index" ON "gm_web_messages" USING btree ("adventure_id","created_at");--> statement-breakpoint
CREATE INDEX "gm_web_turns_adventure_id_started_at_index" ON "gm_web_turns" USING btree ("adventure_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "gm_web_turns_one_running" ON "gm_web_turns" USING btree ("adventure_id") WHERE "gm_web_turns"."status" = 'running';
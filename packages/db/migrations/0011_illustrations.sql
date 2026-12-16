CREATE TYPE "public"."illustration_status" AS ENUM('pending', 'ready', 'failed');--> statement-breakpoint
CREATE TABLE "illustration_images" (
	"illustration_id" uuid PRIMARY KEY NOT NULL,
	"mime" text NOT NULL,
	"image" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "illustrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adventure_id" uuid NOT NULL,
	"scene_id" uuid,
	"event_id" uuid,
	"author_id" uuid NOT NULL,
	"source" "actor_type" NOT NULL,
	"caption" text NOT NULL,
	"description" text NOT NULL,
	"style" text NOT NULL,
	"shape" text NOT NULL,
	"status" "illustration_status" DEFAULT 'pending' NOT NULL,
	"error" text,
	"service" text NOT NULL,
	"model" text NOT NULL,
	"width" integer,
	"height" integer,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "image_usage" (
	"month" text PRIMARY KEY NOT NULL,
	"images" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "illustration_images" ADD CONSTRAINT "illustration_images_illustration_id_illustrations_id_fk" FOREIGN KEY ("illustration_id") REFERENCES "public"."illustrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "illustrations" ADD CONSTRAINT "illustrations_adventure_id_adventures_id_fk" FOREIGN KEY ("adventure_id") REFERENCES "public"."adventures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "illustrations" ADD CONSTRAINT "illustrations_scene_id_scenes_id_fk" FOREIGN KEY ("scene_id") REFERENCES "public"."scenes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "illustrations" ADD CONSTRAINT "illustrations_event_id_oracle_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."oracle_events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "illustrations" ADD CONSTRAINT "illustrations_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "illustrations_adventure_id_index" ON "illustrations" USING btree ("adventure_id");
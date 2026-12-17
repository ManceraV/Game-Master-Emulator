CREATE TABLE "portrait_images" (
	"portrait_id" uuid PRIMARY KEY NOT NULL,
	"mime" text NOT NULL,
	"image" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portraits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"player_character_id" uuid,
	"element_id" uuid,
	"author_id" uuid,
	"source" "actor_type" NOT NULL,
	"description" text NOT NULL,
	"style" text,
	"status" "illustration_status" DEFAULT 'pending' NOT NULL,
	"error" text,
	"service" text,
	"model" text,
	"width" integer,
	"height" integer,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"image_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portraits_one_character" CHECK (num_nonnulls("portraits"."player_character_id", "portraits"."element_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "illustrations" ALTER COLUMN "style" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "illustrations" ALTER COLUMN "service" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "illustrations" ALTER COLUMN "model" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "illustrations" ADD COLUMN "portrait_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "illustrations" ADD COLUMN "portraits_sent" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "portrait_images" ADD CONSTRAINT "portrait_images_portrait_id_portraits_id_fk" FOREIGN KEY ("portrait_id") REFERENCES "public"."portraits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portraits" ADD CONSTRAINT "portraits_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portraits" ADD CONSTRAINT "portraits_player_character_id_player_characters_id_fk" FOREIGN KEY ("player_character_id") REFERENCES "public"."player_characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portraits" ADD CONSTRAINT "portraits_element_id_elements_id_fk" FOREIGN KEY ("element_id") REFERENCES "public"."elements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portraits" ADD CONSTRAINT "portraits_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "portraits_campaign_id_index" ON "portraits" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "portraits_player_character_id_index" ON "portraits" USING btree ("player_character_id");--> statement-breakpoint
CREATE UNIQUE INDEX "portraits_element_id_index" ON "portraits" USING btree ("element_id");
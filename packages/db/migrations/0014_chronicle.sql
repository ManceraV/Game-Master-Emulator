CREATE TABLE "chronicle_chapters" (
	"scene_id" uuid PRIMARY KEY NOT NULL,
	"adventure_id" uuid NOT NULL,
	"title" text,
	"body" text NOT NULL,
	"source" "actor_type" NOT NULL,
	"author_id" uuid,
	"chosen" boolean DEFAULT true NOT NULL,
	"written_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chronicle_chapters" ADD CONSTRAINT "chronicle_chapters_scene_id_scenes_id_fk" FOREIGN KEY ("scene_id") REFERENCES "public"."scenes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chronicle_chapters" ADD CONSTRAINT "chronicle_chapters_adventure_id_adventures_id_fk" FOREIGN KEY ("adventure_id") REFERENCES "public"."adventures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chronicle_chapters" ADD CONSTRAINT "chronicle_chapters_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chronicle_chapters_adventure_id_index" ON "chronicle_chapters" USING btree ("adventure_id");
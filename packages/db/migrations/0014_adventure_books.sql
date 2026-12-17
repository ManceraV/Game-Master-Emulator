CREATE TABLE "adventure_book_images" (
	"book_id" uuid NOT NULL,
	"key" text NOT NULL,
	"mime" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"image" "bytea" NOT NULL,
	CONSTRAINT "adventure_book_images_book_id_key_pk" PRIMARY KEY("book_id","key")
);
--> statement-breakpoint
CREATE TABLE "adventure_books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"info" jsonb NOT NULL,
	"content" jsonb NOT NULL,
	"bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "adventure_books_ownerId_key_unique" UNIQUE("owner_id","key")
);
--> statement-breakpoint
CREATE TABLE "adventure_reveals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adventure_id" uuid NOT NULL,
	"scene_id" uuid,
	"illustration_id" uuid,
	"source" "actor_type" NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	"result" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "adventures" ADD COLUMN "book_id" uuid;--> statement-breakpoint
ALTER TABLE "adventure_book_images" ADD CONSTRAINT "adventure_book_images_book_id_adventure_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."adventure_books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adventure_books" ADD CONSTRAINT "adventure_books_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adventure_reveals" ADD CONSTRAINT "adventure_reveals_adventure_id_adventures_id_fk" FOREIGN KEY ("adventure_id") REFERENCES "public"."adventures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adventure_reveals" ADD CONSTRAINT "adventure_reveals_scene_id_scenes_id_fk" FOREIGN KEY ("scene_id") REFERENCES "public"."scenes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adventure_reveals" ADD CONSTRAINT "adventure_reveals_illustration_id_illustrations_id_fk" FOREIGN KEY ("illustration_id") REFERENCES "public"."illustrations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adventure_reveals_adventure_id_index" ON "adventure_reveals" USING btree ("adventure_id");--> statement-breakpoint
ALTER TABLE "adventures" ADD CONSTRAINT "adventures_book_id_adventure_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."adventure_books"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adventures_book_id_index" ON "adventures" USING btree ("book_id");
ALTER TYPE "public"."oracle_event_kind" ADD VALUE 'backtrack';--> statement-breakpoint
ALTER TYPE "public"."oracle_event_kind" ADD VALUE 'gmCorrection';--> statement-breakpoint
CREATE TABLE "adventure_checkpoints" (
	"adventure_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"end_seq" integer NOT NULL,
	"state" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "adventure_checkpoints_adventure_id_seq_pk" PRIMARY KEY("adventure_id","seq")
);
--> statement-breakpoint
ALTER TABLE "scenes" DROP CONSTRAINT "scenes_adventureId_number_unique";--> statement-breakpoint
ALTER TABLE "scenes" ADD COLUMN "undone_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "adventure_checkpoints" ADD CONSTRAINT "adventure_checkpoints_adventure_id_adventures_id_fk" FOREIGN KEY ("adventure_id") REFERENCES "public"."adventures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "scenes_adventure_id_number_index" ON "scenes" USING btree ("adventure_id","number") WHERE undone_at is null;
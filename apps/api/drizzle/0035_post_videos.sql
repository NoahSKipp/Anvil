CREATE TABLE IF NOT EXISTS "post_videos" (
	"post_id" uuid PRIMARY KEY NOT NULL REFERENCES "workout_posts"("id") ON DELETE cascade,
	"mime" text NOT NULL,
	"seconds" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"bytes" integer NOT NULL,
	"poster" text NOT NULL,
	"data" bytea NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "post_videos" ALTER COLUMN "data" SET STORAGE EXTERNAL;

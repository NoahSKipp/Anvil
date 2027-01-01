CREATE TABLE IF NOT EXISTS "user_strava" (
	"user_id" uuid PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"enabled" boolean DEFAULT true NOT NULL,
	"athlete_name" text,
	"access_token_encrypted" text NOT NULL,
	"refresh_token_encrypted" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "strava_activity_id" text;
--> statement-breakpoint
ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "strava_sync_status" text;
--> statement-breakpoint
ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "strava_sync_error" text;
--> statement-breakpoint
ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "strava_synced_at" timestamp with time zone;

ALTER TABLE "foods" ADD COLUMN IF NOT EXISTS "nutrients" jsonb;
--> statement-breakpoint
ALTER TABLE "nutrition_logs" ADD COLUMN IF NOT EXISTS "nutrients" jsonb;
--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN IF NOT EXISTS "nutrients_per_serving" jsonb;
--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN IF NOT EXISTS "cooked_weight_g" double precision;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "saved_meals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"items" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "saved_meals_user_idx" ON "saved_meals" ("user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "fasts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"goal_hours" integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fasts_user_idx" ON "fasts" ("user_id", "started_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "fasts_one_running_uq" ON "fasts" ("user_id") WHERE "ended_at" IS NULL;

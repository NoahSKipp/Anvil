CREATE TABLE IF NOT EXISTS "routine_links" (
	"routine_id" uuid PRIMARY KEY NOT NULL REFERENCES "routines"("id") ON DELETE cascade,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "routine_links_token_uq" ON "routine_links" ("token");

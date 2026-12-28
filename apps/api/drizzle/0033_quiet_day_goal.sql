ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lower_goal_on_quiet_days" boolean DEFAULT false NOT NULL;

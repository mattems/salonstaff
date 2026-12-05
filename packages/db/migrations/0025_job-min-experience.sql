ALTER TABLE "jobs" ADD COLUMN "min_years_experience" integer;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "hide_min_years_experience" boolean DEFAULT false NOT NULL;
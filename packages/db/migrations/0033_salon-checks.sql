ALTER TABLE "salon_claims" ADD COLUMN "owners_asked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "checked_by" text;--> statement-breakpoint
-- D-62: a listing claimed before this was proven by a code to its own details or approved by
-- staff, so it counts as checked. Salons their owners added wait for staff.
UPDATE "salons" SET "checked_at" = "claimed_at", "checked_by" = 'claim'
  WHERE "claimed_at" IS NOT NULL;

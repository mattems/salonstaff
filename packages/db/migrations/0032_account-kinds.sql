ALTER TABLE "users" DROP CONSTRAINT "users_email_unique";--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_phone_number_unique";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "kind" text DEFAULT 'seeker' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "contact_phone" text;--> statement-breakpoint
-- D-61: an account on a salon's team, or with no verified mobile, is a salon's; the rest job
-- seekers'. A salon account's mobile becomes its contact phone: it's never a way in.
UPDATE "users" SET "kind" = 'salon'
  WHERE "phone_number" IS NULL OR NOT "phone_number_verified"
     OR EXISTS (SELECT 1 FROM "salon_members" m WHERE m."user_id" = "users"."id");--> statement-breakpoint
UPDATE "users" SET "contact_phone" = "phone_number", "phone_number" = NULL, "phone_number_verified" = false
  WHERE "kind" = 'salon' AND "phone_number" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "users_kind_email_unique" ON "users" USING btree ("kind","email");--> statement-breakpoint
CREATE UNIQUE INDEX "users_kind_phone_number_unique" ON "users" USING btree ("kind","phone_number");
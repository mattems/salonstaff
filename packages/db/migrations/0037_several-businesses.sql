DROP INDEX "business_members_user_uq";--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "salon_claims" ADD COLUMN "business_id" uuid;--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salon_claims" ADD CONSTRAINT "salon_claims_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "business_members_user_idx" ON "business_members" USING btree ("user_id");
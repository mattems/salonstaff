CREATE TABLE "business_invites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"business_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"salon_ids" uuid[],
	"can_pay" boolean DEFAULT false NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"invited_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_members" (
	"business_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"all_salons" boolean DEFAULT true NOT NULL,
	"can_pay" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_members_business_id_user_id_pk" PRIMARY KEY("business_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "businesses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"free_until" timestamp with time zone,
	"listing_credits" integer DEFAULT 0 NOT NULL,
	"stripe_customer_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"business_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"requested_by" uuid,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "business_id" uuid;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "business_id" uuid;--> statement-breakpoint
ALTER TABLE "business_invites" ADD CONSTRAINT "business_invites_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_invites" ADD CONSTRAINT "business_invites_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_members" ADD CONSTRAINT "business_members_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_members" ADD CONSTRAINT "business_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "business_invites_token_uq" ON "business_invites" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "business_invites_email_uq" ON "business_invites" USING btree ("business_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "business_members_user_uq" ON "business_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_requests_waiting_uq" ON "payment_requests" USING btree ("job_id","kind") WHERE "payment_requests"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "payment_requests_business_idx" ON "payment_requests" USING btree ("business_id","status");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salons" ADD CONSTRAINT "salons_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "salons_business_idx" ON "salons" USING btree ("business_id");--> statement-breakpoint
-- D-76: every salon with a team joins a business. Salons that share anyone on their teams join
-- the same one, so nobody is on two businesses' teams. A business takes the ID of the first of
-- its salons by ID, and the name of its oldest.
CREATE TABLE "d76_groups" AS
WITH RECURSIVE "links" AS (
  SELECT DISTINCT a."salon_id" AS "from_salon", b."salon_id" AS "to_salon"
  FROM "salon_members" a JOIN "salon_members" b ON b."user_id" = a."user_id"
), "reach" AS (
  SELECT "from_salon" AS "start", "to_salon" AS "salon" FROM "links"
  UNION
  SELECT r."start", l."to_salon" FROM "reach" r JOIN "links" l ON l."from_salon" = r."salon"
)
SELECT "start" AS "salon_id", min("salon"::text)::uuid AS "business_id"
FROM "reach" GROUP BY "start";--> statement-breakpoint
-- Their listings added up, the latest free period, and one Stripe customer (its invoices stay
-- reachable through each payment's checkout either way).
INSERT INTO "businesses" ("id", "name", "free_until", "listing_credits", "stripe_customer_id", "created_at", "updated_at")
SELECT g."business_id",
  (array_agg(s."name" ORDER BY s."created_at", s."id"))[1],
  max(s."free_until"),
  sum(s."listing_credits")::int,
  (array_agg(s."stripe_customer_id" ORDER BY s."created_at", s."id") FILTER (WHERE s."stripe_customer_id" IS NOT NULL))[1],
  min(s."created_at"),
  now()
FROM "d76_groups" g JOIN "salons" s ON s."id" = g."salon_id"
GROUP BY g."business_id";--> statement-breakpoint
UPDATE "salons" s SET "business_id" = g."business_id"
FROM "d76_groups" g WHERE g."salon_id" = s."id";--> statement-breakpoint
-- An owner of any of its salons owns the business. A manager on every one of them reaches all
-- salons; one on some keeps those (the salon_members rows they already have).
INSERT INTO "business_members" ("business_id", "user_id", "role", "all_salons", "can_pay", "created_at")
SELECT g."business_id", m."user_id",
  CASE WHEN bool_or(m."role" = 'owner') THEN 'owner' ELSE 'manager' END,
  bool_or(m."role" = 'owner')
    OR count(*) = (SELECT count(*) FROM "d76_groups" g2 WHERE g2."business_id" = g."business_id"),
  false,
  min(m."created_at")
FROM "salon_members" m JOIN "d76_groups" g ON g."salon_id" = m."salon_id"
GROUP BY g."business_id", m."user_id";--> statement-breakpoint
-- Owners and all-salons managers reach every salon of their business, with their business role.
INSERT INTO "salon_members" ("salon_id", "user_id", "role", "created_at")
SELECT s."id", bm."user_id", bm."role", bm."created_at"
FROM "business_members" bm JOIN "salons" s ON s."business_id" = bm."business_id"
WHERE bm."all_salons"
ON CONFLICT ("salon_id", "user_id") DO UPDATE SET "role" = excluded."role";--> statement-breakpoint
-- Open invites move to the business, so the links already emailed keep working: an owner's to
-- every salon, a manager's to the salon they were invited to (every salon when there's one).
INSERT INTO "business_invites" ("id", "business_id", "email", "role", "salon_ids", "can_pay", "token_hash", "expires_at", "invited_by", "created_at")
SELECT i."id", s."business_id", i."email", i."role",
  CASE
    WHEN i."role" = 'owner'
      OR (SELECT count(*) FROM "salons" o WHERE o."business_id" = s."business_id") = 1
    THEN NULL
    ELSE ARRAY[i."salon_id"]
  END,
  false, i."token_hash", i."expires_at", i."invited_by", i."created_at"
FROM "salon_invites" i JOIN "salons" s ON s."id" = i."salon_id"
WHERE s."business_id" IS NOT NULL AND i."expires_at" > now()
ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "payments" p SET "business_id" = s."business_id"
FROM "salons" s WHERE s."id" = p."salon_id";--> statement-breakpoint
DROP TABLE "d76_groups";

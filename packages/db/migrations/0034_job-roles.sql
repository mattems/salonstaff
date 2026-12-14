CREATE TABLE "job_role_slugs" (
	"slug" text PRIMARY KEY NOT NULL,
	"role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_roles" (
	"value" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"slug" text NOT NULL,
	"group" text NOT NULL,
	"position" integer NOT NULL,
	"popular" boolean DEFAULT false NOT NULL,
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_role_slugs" ADD CONSTRAINT "job_role_slugs_role_job_roles_value_fk" FOREIGN KEY ("role") REFERENCES "public"."job_roles"("value") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_role_slugs_role_idx" ON "job_role_slugs" USING btree ("role");--> statement-breakpoint
CREATE UNIQUE INDEX "job_roles_slug_idx" ON "job_roles" USING btree ("slug");--> statement-breakpoint
-- The roles that were built into the code until now (D-72), with the slugs already live.
INSERT INTO "job_roles" ("value", "label", "slug", "group", "position", "popular") VALUES
('senior_stylist', 'Senior Stylist', 'senior-stylist', 'hair', 1, false),
('stylist', 'Hairdresser / Stylist', 'hairdresser', 'hair', 2, true),
('junior_stylist', 'Junior Stylist', 'junior-stylist', 'hair', 3, false),
('apprentice_hair', 'Apprentice Hairdresser', 'apprentice-hairdresser', 'hair', 4, true),
('colourist', 'Colourist', 'colourist', 'hair', 5, true),
('barber', 'Barber', 'barber', 'hair', 6, true),
('beauty_therapist', 'Beauty Therapist', 'beauty-therapist', 'beauty', 7, true),
('nail_technician', 'Nail Technician', 'nail-technician', 'beauty', 8, true),
('lash_brow', 'Lash & Brow Technician', 'lash-and-brow-technician', 'beauty', 9, true),
('makeup_artist', 'Makeup Artist', 'makeup-artist', 'beauty', 10, false),
('skin_therapist', 'Skin / Dermal Therapist', 'dermal-therapist', 'beauty', 11, false),
('massage_spa', 'Massage & Spa Therapist', 'massage-therapist', 'beauty', 12, false),
('apprentice_beauty', 'Apprentice / Trainee Beauty', 'beauty-apprentice', 'beauty', 13, false),
('salon_manager', 'Salon Manager', 'salon-manager', 'salon', 14, false),
('receptionist', 'Salon Coordinator / Reception', 'salon-receptionist', 'salon', 15, false),
('educator', 'Educator / Trainer', 'salon-educator', 'salon', 16, false);
--> statement-breakpoint
-- Any other role a job has (there should be none), kept as a retired role so the jobs keep it.
INSERT INTO "job_roles" ("value", "label", "slug", "group", "position", "retired_at")
SELECT DISTINCT "role", "role", replace("role", '_', '-'), 'hair', 100, now() FROM "jobs"
WHERE "role" NOT IN (SELECT "value" FROM "job_roles")
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "job_role_slugs" ("slug", "role") SELECT "slug", "value" FROM "job_roles";
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_role_job_roles_value_fk" FOREIGN KEY ("role") REFERENCES "public"."job_roles"("value") ON DELETE no action ON UPDATE no action;

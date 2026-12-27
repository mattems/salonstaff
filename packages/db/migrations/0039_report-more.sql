CREATE TABLE "salon_blocked_seekers" (
	"salon_id" uuid NOT NULL,
	"seeker_id" uuid NOT NULL,
	"blocked_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "salon_blocked_seekers_salon_id_seeker_id_pk" PRIMARY KEY("salon_id","seeker_id")
);
--> statement-breakpoint
ALTER TABLE "conversation_reports" ADD COLUMN "about" text DEFAULT 'messages' NOT NULL;--> statement-breakpoint
ALTER TABLE "conversation_reports" ADD COLUMN "job_id" uuid;--> statement-breakpoint
ALTER TABLE "conversation_reports" ADD COLUMN "seeker_id" uuid;--> statement-breakpoint
ALTER TABLE "conversation_reports" ADD COLUMN "copy" jsonb;--> statement-breakpoint
ALTER TABLE "salon_blocked_seekers" ADD CONSTRAINT "salon_blocked_seekers_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salon_blocked_seekers" ADD CONSTRAINT "salon_blocked_seekers_seeker_id_users_id_fk" FOREIGN KEY ("seeker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salon_blocked_seekers" ADD CONSTRAINT "salon_blocked_seekers_blocked_by_users_id_fk" FOREIGN KEY ("blocked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "salon_blocked_seekers_seeker_idx" ON "salon_blocked_seekers" USING btree ("seeker_id");--> statement-breakpoint
ALTER TABLE "conversation_reports" ADD CONSTRAINT "conversation_reports_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_reports" ADD CONSTRAINT "conversation_reports_seeker_id_users_id_fk" FOREIGN KEY ("seeker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversation_reports_seeker_idx" ON "conversation_reports" USING btree ("seeker_id","created_at");
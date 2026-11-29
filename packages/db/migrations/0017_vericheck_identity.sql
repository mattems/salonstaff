CREATE TABLE "webhook_events" (
	"source" text NOT NULL,
	"event_id" text NOT NULL,
	"type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "webhook_events_source_event_id_pk" PRIMARY KEY("source","event_id")
);
--> statement-breakpoint
ALTER TABLE "seeker_checks" ADD COLUMN "receipt" text;--> statement-breakpoint
ALTER TABLE "seeker_checks" ADD COLUMN "person_id" text;--> statement-breakpoint
CREATE INDEX "webhook_events_created_idx" ON "webhook_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "seeker_checks_person_idx" ON "seeker_checks" USING btree ("person_id");
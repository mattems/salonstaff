ALTER TABLE "conversation_messages" ADD COLUMN "from_status" text;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD COLUMN "to_status" text;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD COLUMN "seeker_sees" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "closed_by" uuid;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
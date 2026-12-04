CREATE TABLE "conversation_catch_up_hides" (
	"catch_up_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_catch_up_hides_catch_up_id_user_id_pk" PRIMARY KEY("catch_up_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "conversation_catch_ups" (
	"id" uuid PRIMARY KEY NOT NULL,
	"conversation_id" uuid NOT NULL,
	"asked_by" uuid,
	"summary" text NOT NULL,
	"points" jsonb NOT NULL,
	"messages_summarised" integer NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conversation_catch_up_hides" ADD CONSTRAINT "conversation_catch_up_hides_catch_up_id_conversation_catch_ups_id_fk" FOREIGN KEY ("catch_up_id") REFERENCES "public"."conversation_catch_ups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_catch_up_hides" ADD CONSTRAINT "conversation_catch_up_hides_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_catch_ups" ADD CONSTRAINT "conversation_catch_ups_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_catch_ups" ADD CONSTRAINT "conversation_catch_ups_asked_by_users_id_fk" FOREIGN KEY ("asked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversation_catch_ups_conversation_idx" ON "conversation_catch_ups" USING btree ("conversation_id");
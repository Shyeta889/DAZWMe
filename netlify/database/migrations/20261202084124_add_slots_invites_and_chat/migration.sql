CREATE TABLE "conversation" (
	"conversation_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"conversation_type" text DEFAULT 'direct' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversation_participant" (
	"conversation_id" uuid,
	"user_id" uuid,
	CONSTRAINT "conversation_participant_pkey" PRIMARY KEY("conversation_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "direct_conversation" (
	"conversation_id" uuid PRIMARY KEY,
	"matching_context" text
);
--> statement-breakpoint
CREATE TABLE "friendship" (
	"user_id" uuid,
	"friend_id" uuid,
	"f_request_id" uuid,
	"conversation_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friendship_pkey" PRIMARY KEY("user_id","friend_id"),
	CONSTRAINT "friendship_order_check" CHECK ("user_id" < "friend_id")
);
--> statement-breakpoint
CREATE TABLE "message" (
	"message_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"conversation_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"message_text" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"notification_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"notification_type" text NOT NULL,
	"notification_message" text NOT NULL,
	"silent_notification" boolean DEFAULT false NOT NULL,
	"read_status" text DEFAULT 'unread' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_availability_slot" (
	"user_id" uuid,
	"day_of_week" text,
	"time_slot" text,
	CONSTRAINT "user_availability_slot_pkey" PRIMARY KEY("user_id","day_of_week","time_slot"),
	CONSTRAINT "user_availability_slot_day_check" CHECK ("day_of_week" IN ('monday','tuesday','wednesday','thursday','friday','saturday','sunday')),
	CONSTRAINT "user_availability_slot_slot_check" CHECK ("time_slot" IN ('morning','afternoon','night'))
);
--> statement-breakpoint
ALTER TABLE "app_user" ADD COLUMN "street_address" text;--> statement-breakpoint
ALTER TABLE "app_user" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "app_user" ADD COLUMN "state" text;--> statement-breakpoint
ALTER TABLE "friend_request" ADD COLUMN "request_type" text DEFAULT 'friend' NOT NULL;--> statement-breakpoint
ALTER TABLE "friend_request" ADD COLUMN "message" text;--> statement-breakpoint
ALTER TABLE "friend_request" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "friend_request" ADD COLUMN "responded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_profile" ADD COLUMN "photo_key" text;--> statement-breakpoint
ALTER TABLE "friend_request" ALTER COLUMN "recipient_id" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "conversation_participant_user_idx" ON "conversation_participant" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "friend_request_open_pair_idx" ON "friend_request" (least("sender_id", "recipient_id"),greatest("sender_id", "recipient_id")) WHERE "f_request_status" = 'pending';--> statement-breakpoint
CREATE INDEX "friendship_friend_idx" ON "friendship" ("friend_id");--> statement-breakpoint
CREATE INDEX "message_conversation_sent_idx" ON "message" ("conversation_id","sent_at");--> statement-breakpoint
CREATE INDEX "notification_user_created_idx" ON "notification" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "user_availability_slot_day_slot_idx" ON "user_availability_slot" ("day_of_week","time_slot");--> statement-breakpoint
CREATE INDEX "user_hobby_hobby_idx" ON "user_hobby" ("hobby_id");--> statement-breakpoint
ALTER TABLE "conversation_participant" ADD CONSTRAINT "conversation_participant_7TM3FP52Sr5f_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversation"("conversation_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conversation_participant" ADD CONSTRAINT "conversation_participant_user_id_app_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "direct_conversation" ADD CONSTRAINT "direct_conversation_IvQktjuVHa45_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversation"("conversation_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "friendship" ADD CONSTRAINT "friendship_user_id_app_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "friendship" ADD CONSTRAINT "friendship_friend_id_app_user_user_id_fkey" FOREIGN KEY ("friend_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "friendship" ADD CONSTRAINT "friendship_f_request_id_friend_request_f_request_id_fkey" FOREIGN KEY ("f_request_id") REFERENCES "friend_request"("f_request_id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "friendship" ADD CONSTRAINT "friendship_conversation_id_conversation_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversation"("conversation_id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_conversation_id_conversation_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversation"("conversation_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_sender_id_app_user_user_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_app_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_availability_slot" ADD CONSTRAINT "user_availability_slot_user_id_app_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "friend_request" DROP CONSTRAINT "friend_request_recipient_id_app_user_user_id_fkey", ADD CONSTRAINT "friend_request_recipient_id_app_user_user_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "app_user"("user_id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "friend_request" ADD CONSTRAINT "friend_request_type_check" CHECK ("request_type" IN ('friend','hi_gem'));--> statement-breakpoint
ALTER TABLE "friend_request" ADD CONSTRAINT "friend_request_status_check" CHECK ("f_request_status" IN ('pending','accepted','declined','expired'));
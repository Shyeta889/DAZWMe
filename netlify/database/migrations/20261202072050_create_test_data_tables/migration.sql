CREATE TABLE "app_user" (
	"user_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"identity_id" text UNIQUE,
	"username" text NOT NULL UNIQUE,
	"email" text NOT NULL UNIQUE,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"phone" text,
	"zip_code" text,
	"source" text DEFAULT 'signup' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "friend_request" (
	"f_request_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"sender_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
	"f_request_status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hobby" (
	"hobby_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"hobby_cat_id" uuid NOT NULL,
	"user_id" uuid,
	"hobby_name" text NOT NULL,
	"hobby_desc" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hobby_category" (
	"hobby_cat_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"hobby_cat_name" text NOT NULL,
	"hobby_cat_desc" text
);
--> statement-breakpoint
CREATE TABLE "user_availability" (
	"user_id" uuid PRIMARY KEY,
	"monday" boolean DEFAULT false NOT NULL,
	"tuesday" boolean DEFAULT false NOT NULL,
	"wednesday" boolean DEFAULT false NOT NULL,
	"thursday" boolean DEFAULT false NOT NULL,
	"friday" boolean DEFAULT false NOT NULL,
	"saturday" boolean DEFAULT false NOT NULL,
	"sunday" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_block" (
	"blocker_id" uuid,
	"blocked_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_block_pkey" PRIMARY KEY("blocker_id","blocked_id")
);
--> statement-breakpoint
CREATE TABLE "user_hobby" (
	"user_id" uuid,
	"hobby_id" uuid,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_hobby_pkey" PRIMARY KEY("user_id","hobby_id")
);
--> statement-breakpoint
CREATE TABLE "user_profile" (
	"user_id" uuid PRIMARY KEY,
	"hobby_cat_id" uuid,
	"bio" text DEFAULT '' NOT NULL,
	"first_name_visible" boolean DEFAULT true NOT NULL,
	"last_name_visible" boolean DEFAULT false NOT NULL,
	"email_visible" boolean DEFAULT false NOT NULL,
	"phone_visible" boolean DEFAULT false NOT NULL,
	"zip_code_visible" boolean DEFAULT false NOT NULL,
	"availability_visible" boolean DEFAULT true NOT NULL,
	"friendship_visible" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "friend_request_sender_idx" ON "friend_request" ("sender_id");--> statement-breakpoint
CREATE INDEX "friend_request_recipient_idx" ON "friend_request" ("recipient_id");--> statement-breakpoint
ALTER TABLE "friend_request" ADD CONSTRAINT "friend_request_sender_id_app_user_user_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "friend_request" ADD CONSTRAINT "friend_request_recipient_id_app_user_user_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "hobby" ADD CONSTRAINT "hobby_hobby_cat_id_hobby_category_hobby_cat_id_fkey" FOREIGN KEY ("hobby_cat_id") REFERENCES "hobby_category"("hobby_cat_id");--> statement-breakpoint
ALTER TABLE "hobby" ADD CONSTRAINT "hobby_user_id_app_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "user_availability" ADD CONSTRAINT "user_availability_user_id_app_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_block" ADD CONSTRAINT "user_block_blocker_id_app_user_user_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_block" ADD CONSTRAINT "user_block_blocked_id_app_user_user_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_hobby" ADD CONSTRAINT "user_hobby_user_id_app_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_hobby" ADD CONSTRAINT "user_hobby_hobby_id_hobby_hobby_id_fkey" FOREIGN KEY ("hobby_id") REFERENCES "hobby"("hobby_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_user_id_app_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_hobby_cat_id_hobby_category_hobby_cat_id_fkey" FOREIGN KEY ("hobby_cat_id") REFERENCES "hobby_category"("hobby_cat_id");
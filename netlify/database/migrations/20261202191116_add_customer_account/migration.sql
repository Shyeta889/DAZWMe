CREATE TABLE "customer_account" (
	"identity_id" text PRIMARY KEY,
	"email" text NOT NULL,
	"full_name" text DEFAULT '' NOT NULL,
	"user_id" uuid,
	"signed_up_at" timestamp with time zone,
	"first_login_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone DEFAULT now() NOT NULL,
	"login_count" integer DEFAULT 0 NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "customer_account_email_idx" ON "customer_account" ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "customer_account_user_idx" ON "customer_account" ("user_id");--> statement-breakpoint
ALTER TABLE "customer_account" ADD CONSTRAINT "customer_account_user_id_app_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE SET NULL;--> statement-breakpoint
-- Backfill: everyone who already logged in and built a profile gets a customer_account row.
INSERT INTO "customer_account" ("identity_id", "email", "full_name", "user_id", "first_login_at", "last_login_at", "login_count", "last_seen_at")
SELECT "identity_id", "email", trim("first_name" || ' ' || "last_name"), "user_id", "created_at", "created_at", 1, "created_at"
FROM "app_user"
WHERE "identity_id" IS NOT NULL
ON CONFLICT ("identity_id") DO NOTHING;

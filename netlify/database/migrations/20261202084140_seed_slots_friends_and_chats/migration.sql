-- 1. Move everyone who signed up through the app from day-only availability to time slots.
--    A day that was marked free becomes free in all three slots (morning, afternoon, night).
INSERT INTO "user_availability_slot" ("user_id", "day_of_week", "time_slot")
SELECT a."user_id", d.day, s.slot
FROM "user_availability" a
CROSS JOIN LATERAL (VALUES
  ('monday', a."monday"), ('tuesday', a."tuesday"), ('wednesday', a."wednesday"), ('thursday', a."thursday"),
  ('friday', a."friday"), ('saturday', a."saturday"), ('sunday', a."sunday")
) AS d(day, free)
CROSS JOIN (VALUES ('morning'), ('afternoon'), ('night')) AS s(slot)
WHERE d.free AND a."user_id"::text NOT LIKE 'd5000000-0000-4000-8000-%'
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- 2. Fictional addresses for the sample users (New York 100xx and Boston 021xx).
UPDATE "app_user" AS u SET "street_address" = v.street, "city" = v.city, "state" = v.state
FROM (VALUES
  ('d5000000-0000-4000-8000-000000000001'::uuid, '101 Sample Avenue', 'New York', 'NY'),
  ('d5000000-0000-4000-8000-000000000002'::uuid, '202 Demo Street', 'New York', 'NY'),
  ('d5000000-0000-4000-8000-000000000003'::uuid, '303 Example Road', 'New York', 'NY'),
  ('d5000000-0000-4000-8000-000000000004'::uuid, '404 Fiction Lane', 'Boston', 'MA'),
  ('d5000000-0000-4000-8000-000000000005'::uuid, '505 Placeholder Place', 'New York', 'NY'),
  ('d5000000-0000-4000-8000-000000000006'::uuid, '606 Test Court', 'Boston', 'MA')
) AS v(id, street, city, state)
WHERE u."user_id" = v.id AND u."street_address" IS NULL;
--> statement-breakpoint

-- 3. Time slots for the sample users, varied so matching shows real differences.
INSERT INTO "user_availability_slot" ("user_id", "day_of_week", "time_slot") VALUES
  ('d5000000-0000-4000-8000-000000000001', 'monday', 'night'),
  ('d5000000-0000-4000-8000-000000000001', 'thursday', 'night'),
  ('d5000000-0000-4000-8000-000000000001', 'saturday', 'morning'),
  ('d5000000-0000-4000-8000-000000000001', 'saturday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000001', 'sunday', 'morning'),
  ('d5000000-0000-4000-8000-000000000002', 'tuesday', 'night'),
  ('d5000000-0000-4000-8000-000000000002', 'thursday', 'night'),
  ('d5000000-0000-4000-8000-000000000002', 'saturday', 'morning'),
  ('d5000000-0000-4000-8000-000000000002', 'sunday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000003', 'monday', 'morning'),
  ('d5000000-0000-4000-8000-000000000003', 'saturday', 'morning'),
  ('d5000000-0000-4000-8000-000000000003', 'saturday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000003', 'sunday', 'morning'),
  ('d5000000-0000-4000-8000-000000000004', 'tuesday', 'morning'),
  ('d5000000-0000-4000-8000-000000000004', 'saturday', 'morning'),
  ('d5000000-0000-4000-8000-000000000004', 'sunday', 'morning'),
  ('d5000000-0000-4000-8000-000000000005', 'wednesday', 'night'),
  ('d5000000-0000-4000-8000-000000000005', 'saturday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000005', 'sunday', 'morning'),
  ('d5000000-0000-4000-8000-000000000005', 'sunday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000006', 'thursday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000006', 'saturday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000006', 'sunday', 'night')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- 4. A few more sample hobbies so Alex (the demo user) has matches nearby.
INSERT INTO "user_hobby" ("user_id", "hobby_id", "added_at") VALUES
  ('d5000000-0000-4000-8000-000000000003', 'd5000000-0000-4000-8000-000000000201', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000005', 'd5000000-0000-4000-8000-000000000202', '2026-10-20T12:00:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- 5. Friendships and their direct conversations (sample_data/09, 11-14).
UPDATE "friend_request" SET "responded_at" = '2026-10-20T12:00:00.000Z'
WHERE "f_request_id" IN ('d5000000-0000-4000-8000-000000000301', 'd5000000-0000-4000-8000-000000000302', 'd5000000-0000-4000-8000-000000000304')
  AND "responded_at" IS NULL;
--> statement-breakpoint
INSERT INTO "conversation" ("conversation_id", "conversation_type", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000401', 'direct', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000402', 'direct', '2026-10-20T12:00:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "conversation_participant" ("conversation_id", "user_id") VALUES
  ('d5000000-0000-4000-8000-000000000401', 'd5000000-0000-4000-8000-000000000001'),
  ('d5000000-0000-4000-8000-000000000401', 'd5000000-0000-4000-8000-000000000002'),
  ('d5000000-0000-4000-8000-000000000402', 'd5000000-0000-4000-8000-000000000003'),
  ('d5000000-0000-4000-8000-000000000402', 'd5000000-0000-4000-8000-000000000004')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "direct_conversation" ("conversation_id", "matching_context") VALUES
  ('d5000000-0000-4000-8000-000000000401', 'Reading partners'),
  ('d5000000-0000-4000-8000-000000000402', 'Fitness accountability')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "friendship" ("user_id", "friend_id", "f_request_id", "conversation_id", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000002', 'd5000000-0000-4000-8000-000000000301', 'd5000000-0000-4000-8000-000000000401', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000003', 'd5000000-0000-4000-8000-000000000004', 'd5000000-0000-4000-8000-000000000302', 'd5000000-0000-4000-8000-000000000402', '2026-10-20T12:00:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "message" ("message_id", "conversation_id", "sender_id", "message_text", "sent_at") VALUES
  ('d5000000-0000-4000-8000-000000000601', 'd5000000-0000-4000-8000-000000000401', 'd5000000-0000-4000-8000-000000000001', 'Demo conversation 1: What would you like to do together?', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000602', 'd5000000-0000-4000-8000-000000000401', 'd5000000-0000-4000-8000-000000000002', 'This is a fictional example reply, for testing only.', '2026-10-20T12:05:00.000Z'),
  ('d5000000-0000-4000-8000-000000000603', 'd5000000-0000-4000-8000-000000000402', 'd5000000-0000-4000-8000-000000000003', 'Demo conversation 2: What would you like to do together?', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000604', 'd5000000-0000-4000-8000-000000000402', 'd5000000-0000-4000-8000-000000000004', 'This is a fictional example reply, for testing only.', '2026-10-20T12:05:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- 6. Demo invites, dated relative to when this migration runs:
--    a Hi Gem to Alex sent yesterday (expires in 6 days), a friend request to Alex from 2 days ago,
--    and an expired Hi Gem Alex sent 8 days ago. Alex's request to Casey (303) is already over 3 days old.
INSERT INTO "friend_request" ("f_request_id", "sender_id", "recipient_id", "request_type", "f_request_status", "message", "expires_at", "responded_at", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000305', 'd5000000-0000-4000-8000-000000000005', 'd5000000-0000-4000-8000-000000000001', 'hi_gem', 'pending',
   'Hi Alex! We both love History. Want to visit a museum on a Sunday morning?', now() + interval '6 days', NULL, now() - interval '1 day'),
  ('d5000000-0000-4000-8000-000000000306', 'd5000000-0000-4000-8000-000000000004', 'd5000000-0000-4000-8000-000000000001', 'friend', 'pending',
   NULL, NULL, NULL, now() - interval '2 days'),
  ('d5000000-0000-4000-8000-000000000307', 'd5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000004', 'hi_gem', 'expired',
   'Hi Riley! Want to swap book recommendations over coffee?', now() - interval '1 day', NULL, now() - interval '8 days')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- 7. Notifications (sample_data/07 plus the demo invites above).
INSERT INTO "notification" ("notification_id", "user_id", "notification_type", "notification_message", "silent_notification", "read_status", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000501', 'd5000000-0000-4000-8000-000000000001', 'welcome', 'Welcome to the DSWM demonstration dataset.', false, 'read', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000502', 'd5000000-0000-4000-8000-000000000002', 'welcome', 'Welcome to the DSWM demonstration dataset.', false, 'unread', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000503', 'd5000000-0000-4000-8000-000000000003', 'welcome', 'Welcome to the DSWM demonstration dataset.', false, 'read', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000504', 'd5000000-0000-4000-8000-000000000004', 'welcome', 'Welcome to the DSWM demonstration dataset.', false, 'unread', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000505', 'd5000000-0000-4000-8000-000000000005', 'welcome', 'Welcome to the DSWM demonstration dataset.', false, 'read', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000506', 'd5000000-0000-4000-8000-000000000006', 'welcome', 'Welcome to the DSWM demonstration dataset.', false, 'unread', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000507', 'd5000000-0000-4000-8000-000000000001', 'hi_gem', 'Sam sent you a Hi Gem. Reply within 7 days to become friends.', false, 'unread', now() - interval '1 day'),
  ('d5000000-0000-4000-8000-000000000508', 'd5000000-0000-4000-8000-000000000001', 'friend_request', 'Riley sent you a friend request.', false, 'unread', now() - interval '2 days')
ON CONFLICT DO NOTHING;

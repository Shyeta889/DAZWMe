-- Richer demo data for presenting the app: more sample users near Alex, realistic chats,
-- and bios that read like real profiles. All records are fictional and marked source = 'sample'.
-- Message times are relative to when this migration runs so the chats look recent.

-- 1. Friendly bios instead of the placeholder text (only where the placeholder is still there).
UPDATE "user_profile" AS p SET "bio" = v.bio, "updated_at" = now()
FROM (VALUES
  ('d5000000-0000-4000-8000-000000000001'::uuid, 'Fictional demo profile for Alex.', 'Bookworm and amateur historian. Always up for a museum morning or a slow Sunday coffee.'),
  ('d5000000-0000-4000-8000-000000000002'::uuid, 'Fictional demo profile for Jordan.', 'History buff who never skips leg day. Looking for museum buddies and gym accountability.'),
  ('d5000000-0000-4000-8000-000000000003'::uuid, 'Fictional demo profile for Casey.', 'Early riser. Gym before work, trails on the weekend, a good book in between.'),
  ('d5000000-0000-4000-8000-000000000004'::uuid, 'Fictional demo profile for Riley.', 'Weekend hiker learning guitar. Happy to swap trail tips for chord tips.'),
  ('d5000000-0000-4000-8000-000000000005'::uuid, 'Fictional demo profile for Sam.', 'Guitarist and painter. Big fan of history podcasts and Sunday afternoon jams.'),
  ('d5000000-0000-4000-8000-000000000006'::uuid, 'Fictional demo profile for Avery.', 'Painter who reads on the train. Looking for a sketching partner in Boston.')
) AS v(id, old_bio, bio)
WHERE p."user_id" = v.id AND p."bio" = v.old_bio;
--> statement-breakpoint

-- 2. Four more sample users in New York, close enough to match with Alex (ZIP 10001).
INSERT INTO "app_user" ("user_id", "username", "email", "first_name", "last_name", "phone", "zip_code", "street_address", "city", "state", "source", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000007', 'demo_morgan', 'morgan.demo@example.com', 'Morgan', 'Chen', '202-555-0106', '10011', '707 Storybook Way', 'New York', 'NY', 'sample', now() - interval '20 days'),
  ('d5000000-0000-4000-8000-000000000008', 'demo_taylor', 'taylor.demo@example.com', 'Taylor', 'Brooks', '202-555-0107', '10009', '808 Archive Street', 'New York', 'NY', 'sample', now() - interval '18 days'),
  ('d5000000-0000-4000-8000-000000000009', 'demo_jamie', 'jamie.demo@example.com', 'Jamie', 'Ortiz', '202-555-0108', '10014', '909 Trailhead Road', 'New York', 'NY', 'sample', now() - interval '12 days'),
  ('d5000000-0000-4000-8000-000000000010', 'demo_priya', 'priya.demo@example.com', 'Priya', 'Shah', '202-555-0109', '10001', '110 Gallery Lane', 'New York', 'NY', 'sample', now() - interval '9 days')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "user_profile" ("user_id", "hobby_cat_id", "bio", "first_name_visible", "last_name_visible", "email_visible", "phone_visible", "zip_code_visible", "availability_visible", "friendship_visible", "updated_at") VALUES
  ('d5000000-0000-4000-8000-000000000007', 'd5000000-0000-4000-8000-000000000101', 'Two books a month and a sketchbook in my bag. Would love a reading buddy.', true, false, false, false, false, true, false, now()),
  ('d5000000-0000-4000-8000-000000000008', 'd5000000-0000-4000-8000-000000000101', 'Walking-tour regular and weekend guitarist. Ask me about old New York.', true, false, false, false, false, true, false, now()),
  ('d5000000-0000-4000-8000-000000000009', 'd5000000-0000-4000-8000-000000000102', 'Trail runner who reads on the subway. Saturdays are for getting out of the city.', true, false, false, false, false, true, false, now()),
  ('d5000000-0000-4000-8000-000000000010', 'd5000000-0000-4000-8000-000000000101', 'Museum member, gym regular and always planning the next exhibit visit.', true, false, false, false, false, true, false, now())
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Hobbies: 201 Reading, 202 History, 203 Gym, 204 Hiking, 205 Guitar, 206 Painting.
INSERT INTO "user_hobby" ("user_id", "hobby_id", "added_at") VALUES
  ('d5000000-0000-4000-8000-000000000007', 'd5000000-0000-4000-8000-000000000201', now()),
  ('d5000000-0000-4000-8000-000000000007', 'd5000000-0000-4000-8000-000000000206', now()),
  ('d5000000-0000-4000-8000-000000000008', 'd5000000-0000-4000-8000-000000000202', now()),
  ('d5000000-0000-4000-8000-000000000008', 'd5000000-0000-4000-8000-000000000205', now()),
  ('d5000000-0000-4000-8000-000000000009', 'd5000000-0000-4000-8000-000000000201', now()),
  ('d5000000-0000-4000-8000-000000000009', 'd5000000-0000-4000-8000-000000000204', now()),
  ('d5000000-0000-4000-8000-000000000010', 'd5000000-0000-4000-8000-000000000202', now()),
  ('d5000000-0000-4000-8000-000000000010', 'd5000000-0000-4000-8000-000000000203', now())
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Each overlaps at least one of Alex's slots (Mon/Thu night, Sat morning/afternoon, Sun morning).
INSERT INTO "user_availability_slot" ("user_id", "day_of_week", "time_slot") VALUES
  ('d5000000-0000-4000-8000-000000000007', 'monday', 'night'),
  ('d5000000-0000-4000-8000-000000000007', 'wednesday', 'night'),
  ('d5000000-0000-4000-8000-000000000007', 'saturday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000008', 'thursday', 'night'),
  ('d5000000-0000-4000-8000-000000000008', 'sunday', 'morning'),
  ('d5000000-0000-4000-8000-000000000008', 'sunday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000009', 'saturday', 'morning'),
  ('d5000000-0000-4000-8000-000000000009', 'saturday', 'afternoon'),
  ('d5000000-0000-4000-8000-000000000009', 'tuesday', 'night'),
  ('d5000000-0000-4000-8000-000000000010', 'monday', 'night'),
  ('d5000000-0000-4000-8000-000000000010', 'sunday', 'morning'),
  ('d5000000-0000-4000-8000-000000000010', 'friday', 'afternoon')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- 3. Two new friendships for Alex: Morgan's Hi Gem that Alex replied to, and Alex's friend request Taylor accepted.
--    Plus a fresh Hi Gem from Alex to Priya that is still waiting. Jamie stays a plain match.
INSERT INTO "friend_request" ("f_request_id", "sender_id", "recipient_id", "request_type", "f_request_status", "message", "expires_at", "responded_at", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000308', 'd5000000-0000-4000-8000-000000000007', 'd5000000-0000-4000-8000-000000000001', 'hi_gem', 'accepted',
   'Hi Alex! I saw you love reading too. What are you reading right now?', now() + interval '5 days', now() - interval '1 day 20 hours', now() - interval '2 days'),
  ('d5000000-0000-4000-8000-000000000309', 'd5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000008', 'friend', 'accepted',
   NULL, NULL, now() - interval '6 days', now() - interval '7 days'),
  ('d5000000-0000-4000-8000-000000000310', 'd5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000010', 'hi_gem', 'pending',
   'Hi Priya! We are both free Sunday mornings. Want to check out the new exhibit at the Met?', now() + interval '7 days', NULL, now() - interval '3 hours')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "conversation" ("conversation_id", "conversation_type", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000403', 'direct', now() - interval '1 day 20 hours'),
  ('d5000000-0000-4000-8000-000000000404', 'direct', now() - interval '6 days')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "conversation_participant" ("conversation_id", "user_id") VALUES
  ('d5000000-0000-4000-8000-000000000403', 'd5000000-0000-4000-8000-000000000001'),
  ('d5000000-0000-4000-8000-000000000403', 'd5000000-0000-4000-8000-000000000007'),
  ('d5000000-0000-4000-8000-000000000404', 'd5000000-0000-4000-8000-000000000001'),
  ('d5000000-0000-4000-8000-000000000404', 'd5000000-0000-4000-8000-000000000008')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "direct_conversation" ("conversation_id", "matching_context") VALUES
  ('d5000000-0000-4000-8000-000000000403', 'Hi Gem 💎 · Reading'),
  ('d5000000-0000-4000-8000-000000000404', 'Friend request · History')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "friendship" ("user_id", "friend_id", "f_request_id", "conversation_id", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000007', 'd5000000-0000-4000-8000-000000000308', 'd5000000-0000-4000-8000-000000000403', now() - interval '1 day 20 hours'),
  ('d5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000008', 'd5000000-0000-4000-8000-000000000309', 'd5000000-0000-4000-8000-000000000404', now() - interval '6 days')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- 4. Replace the "for testing only" placeholder messages with a natural conversation.
UPDATE "message" AS m SET "message_text" = v.txt, "sent_at" = now() - v.ago
FROM (VALUES
  ('d5000000-0000-4000-8000-000000000601'::uuid, 'Hey Jordan! Looks like we both love history. Have you been to the New-York Historical Society?', interval '3 days 2 hours'),
  ('d5000000-0000-4000-8000-000000000602'::uuid, 'Not yet, it has been on my list forever! Are you free Saturday morning?', interval '3 days 1 hour'),
  ('d5000000-0000-4000-8000-000000000603'::uuid, 'Morning run before work tomorrow?', interval '2 days 4 hours'),
  ('d5000000-0000-4000-8000-000000000604'::uuid, 'Only if there is coffee after! 6:30 at the park entrance?', interval '2 days 3 hours')
) AS v(id, txt, ago)
WHERE m."message_id" = v.id AND m."message_text" LIKE ANY (ARRAY['Demo conversation%', 'This is a fictional example reply%']);
--> statement-breakpoint
INSERT INTO "message" ("message_id", "conversation_id", "sender_id", "message_text", "sent_at") VALUES
  -- Alex and Jordan
  ('d5000000-0000-4000-8000-000000000611', 'd5000000-0000-4000-8000-000000000401', 'd5000000-0000-4000-8000-000000000001', 'Saturday morning works. Meet at 10 by the main entrance?', now() - interval '3 days'),
  ('d5000000-0000-4000-8000-000000000612', 'd5000000-0000-4000-8000-000000000401', 'd5000000-0000-4000-8000-000000000002', 'Perfect, see you there 🙂', now() - interval '2 days 23 hours'),
  ('d5000000-0000-4000-8000-000000000613', 'd5000000-0000-4000-8000-000000000401', 'd5000000-0000-4000-8000-000000000002', 'That was so much fun! Want to make it a monthly thing?', now() - interval '5 hours'),
  ('d5000000-0000-4000-8000-000000000614', 'd5000000-0000-4000-8000-000000000401', 'd5000000-0000-4000-8000-000000000001', 'Definitely. Next month the Tenement Museum?', now() - interval '4 hours'),
  -- Alex and Morgan (started from Morgan's Hi Gem)
  ('d5000000-0000-4000-8000-000000000621', 'd5000000-0000-4000-8000-000000000403', 'd5000000-0000-4000-8000-000000000007', 'Hi Alex! I saw you love reading too. What are you reading right now?', now() - interval '2 days'),
  ('d5000000-0000-4000-8000-000000000622', 'd5000000-0000-4000-8000-000000000403', 'd5000000-0000-4000-8000-000000000001', 'Hi Morgan! Just started The Overstory. How about you?', now() - interval '1 day 20 hours'),
  ('d5000000-0000-4000-8000-000000000623', 'd5000000-0000-4000-8000-000000000403', 'd5000000-0000-4000-8000-000000000007', 'Oh, I loved that one. I am halfway through Piranesi.', now() - interval '1 day 19 hours'),
  ('d5000000-0000-4000-8000-000000000624', 'd5000000-0000-4000-8000-000000000403', 'd5000000-0000-4000-8000-000000000001', 'Want to start a little two-person book club? Monday nights work for me.', now() - interval '1 day 2 hours'),
  ('d5000000-0000-4000-8000-000000000625', 'd5000000-0000-4000-8000-000000000403', 'd5000000-0000-4000-8000-000000000007', 'Love that idea. The café near Union Square, Monday at 7?', now() - interval '50 minutes'),
  ('d5000000-0000-4000-8000-000000000626', 'd5000000-0000-4000-8000-000000000403', 'd5000000-0000-4000-8000-000000000001', 'Deal! I will bring my copy 📚', now() - interval '35 minutes'),
  -- Alex and Taylor (started from Alex's friend request)
  ('d5000000-0000-4000-8000-000000000631', 'd5000000-0000-4000-8000-000000000404', 'd5000000-0000-4000-8000-000000000008', 'Thanks for the add, Alex! Always nice to meet another history nerd 👋', now() - interval '6 days'),
  ('d5000000-0000-4000-8000-000000000632', 'd5000000-0000-4000-8000-000000000404', 'd5000000-0000-4000-8000-000000000001', 'Same here! Do you have a favourite era?', now() - interval '5 days 23 hours'),
  ('d5000000-0000-4000-8000-000000000633', 'd5000000-0000-4000-8000-000000000404', 'd5000000-0000-4000-8000-000000000008', 'Revolutionary War, for sure. There is a walking tour of Lower Manhattan on Sunday mornings. Interested?', now() - interval '5 days 22 hours'),
  ('d5000000-0000-4000-8000-000000000634', 'd5000000-0000-4000-8000-000000000404', 'd5000000-0000-4000-8000-000000000001', 'Count me in for this Sunday!', now() - interval '5 days 21 hours'),
  ('d5000000-0000-4000-8000-000000000635', 'd5000000-0000-4000-8000-000000000404', 'd5000000-0000-4000-8000-000000000008', 'Great tour today. Same time next week? I can bring my guitar for the picnic after.', now() - interval '1 day 6 hours')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- 5. Notifications Alex would have received.
INSERT INTO "notification" ("notification_id", "user_id", "notification_type", "notification_message", "silent_notification", "read_status", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000509', 'd5000000-0000-4000-8000-000000000001', 'hi_gem', 'Morgan sent you a Hi Gem. Reply within 7 days to become friends.', false, 'read', now() - interval '2 days'),
  ('d5000000-0000-4000-8000-000000000510', 'd5000000-0000-4000-8000-000000000001', 'friend_accepted', 'Taylor accepted your friend request. You can message each other now.', false, 'read', now() - interval '6 days'),
  ('d5000000-0000-4000-8000-000000000511', 'd5000000-0000-4000-8000-000000000010', 'hi_gem', 'Alex sent you a Hi Gem. Reply within 7 days to become friends.', false, 'unread', now() - interval '3 hours')
ON CONFLICT DO NOTHING;

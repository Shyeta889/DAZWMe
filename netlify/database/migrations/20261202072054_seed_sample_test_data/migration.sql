-- Seed the fictional records from /sample_data so the app starts with test data.
-- Sample users have no login (identity_id is NULL) and are marked source = 'sample'.
INSERT INTO "app_user" ("user_id", "username", "email", "first_name", "last_name", "phone", "zip_code", "source", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000001', 'demo_alex', 'alex.demo@example.com', 'Alex', 'Rivera', '202-555-0100', '10001', 'sample', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000002', 'demo_jordan', 'jordan.demo@example.com', 'Jordan', 'Lee', '202-555-0101', '10002', 'sample', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000003', 'demo_casey', 'casey.demo@example.com', 'Casey', 'Morgan', '202-555-0102', '10003', 'sample', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000004', 'demo_riley', 'riley.demo@example.com', 'Riley', 'Parker', '202-555-0103', '02108', 'sample', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000005', 'demo_sam', 'sam.demo@example.com', 'Sam', 'Taylor', '202-555-0104', '10004', 'sample', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000006', 'demo_avery', 'avery.demo@example.com', 'Avery', 'Quinn', '202-555-0105', '02109', 'sample', '2026-10-20T12:00:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "hobby_category" ("hobby_cat_id", "hobby_cat_name", "hobby_cat_desc") VALUES
  ('d5000000-0000-4000-8000-000000000101', 'Reading and Learning', 'Fictional sample category for books and study'),
  ('d5000000-0000-4000-8000-000000000102', 'Fitness and Outdoors', 'Fictional sample category for exercise and outdoor hobbies'),
  ('d5000000-0000-4000-8000-000000000103', 'Music and Arts', 'Fictional sample category for creative hobbies')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "hobby" ("hobby_id", "hobby_cat_id", "user_id", "hobby_name", "hobby_desc", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000201', 'd5000000-0000-4000-8000-000000000101', 'd5000000-0000-4000-8000-000000000001', 'Reading', 'Book discussions and reading partners', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000202', 'd5000000-0000-4000-8000-000000000101', 'd5000000-0000-4000-8000-000000000002', 'History', 'History discussions and museum interests', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000203', 'd5000000-0000-4000-8000-000000000102', 'd5000000-0000-4000-8000-000000000003', 'Gym', 'Workout accountability', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000204', 'd5000000-0000-4000-8000-000000000102', 'd5000000-0000-4000-8000-000000000004', 'Hiking', 'Local walking and hiking interests', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000205', 'd5000000-0000-4000-8000-000000000103', 'd5000000-0000-4000-8000-000000000005', 'Guitar', 'Practice and music collaboration', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000206', 'd5000000-0000-4000-8000-000000000103', 'd5000000-0000-4000-8000-000000000006', 'Painting', 'Creative painting sessions', '2026-10-20T12:00:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "user_profile" ("user_id", "hobby_cat_id", "bio", "first_name_visible", "last_name_visible", "email_visible", "phone_visible", "zip_code_visible", "availability_visible", "friendship_visible", "updated_at") VALUES
  ('d5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000101', 'Fictional demo profile for Alex.', true, false, false, false, false, true, false, '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000002', 'd5000000-0000-4000-8000-000000000102', 'Fictional demo profile for Jordan.', true, false, false, false, false, true, false, '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000003', 'd5000000-0000-4000-8000-000000000103', 'Fictional demo profile for Casey.', true, false, false, false, false, true, false, '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000004', 'd5000000-0000-4000-8000-000000000101', 'Fictional demo profile for Riley.', true, false, false, false, false, true, false, '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000005', 'd5000000-0000-4000-8000-000000000102', 'Fictional demo profile for Sam.', true, false, false, false, false, true, false, '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000006', 'd5000000-0000-4000-8000-000000000103', 'Fictional demo profile for Avery.', true, false, false, false, false, true, false, '2026-10-20T12:00:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "user_availability" ("user_id", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday") VALUES
  ('d5000000-0000-4000-8000-000000000001', true, false, false, true, false, true, true),
  ('d5000000-0000-4000-8000-000000000002', false, true, false, true, false, true, true),
  ('d5000000-0000-4000-8000-000000000003', true, false, false, true, false, true, true),
  ('d5000000-0000-4000-8000-000000000004', false, true, false, true, false, true, true),
  ('d5000000-0000-4000-8000-000000000005', true, false, false, true, false, true, true),
  ('d5000000-0000-4000-8000-000000000006', false, true, false, true, false, true, true)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "user_hobby" ("user_id", "hobby_id", "added_at") VALUES
  ('d5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000201', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000202', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000002', 'd5000000-0000-4000-8000-000000000202', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000002', 'd5000000-0000-4000-8000-000000000203', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000003', 'd5000000-0000-4000-8000-000000000203', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000003', 'd5000000-0000-4000-8000-000000000204', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000004', 'd5000000-0000-4000-8000-000000000204', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000004', 'd5000000-0000-4000-8000-000000000205', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000005', 'd5000000-0000-4000-8000-000000000205', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000005', 'd5000000-0000-4000-8000-000000000206', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000006', 'd5000000-0000-4000-8000-000000000206', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000006', 'd5000000-0000-4000-8000-000000000201', '2026-10-20T12:00:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "friend_request" ("f_request_id", "sender_id", "recipient_id", "f_request_status", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000301', 'd5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000002', 'accepted', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000302', 'd5000000-0000-4000-8000-000000000003', 'd5000000-0000-4000-8000-000000000004', 'accepted', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000303', 'd5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000003', 'pending', '2026-10-20T12:00:00.000Z'),
  ('d5000000-0000-4000-8000-000000000304', 'd5000000-0000-4000-8000-000000000005', 'd5000000-0000-4000-8000-000000000006', 'declined', '2026-10-20T12:00:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "user_block" ("blocker_id", "blocked_id", "created_at") VALUES
  ('d5000000-0000-4000-8000-000000000006', 'd5000000-0000-4000-8000-000000000001', '2026-10-20T12:00:00.000Z')
ON CONFLICT DO NOTHING;

-- Add more hobbies to the catalog, filed under the existing categories.
-- Fixed IDs + ON CONFLICT make this safe to re-run, and the NOT EXISTS check skips
-- any hobby whose name was already added by hand (case-insensitive), so no duplicates.
INSERT INTO "hobby" ("hobby_id", "hobby_cat_id", "user_id", "hobby_name", "hobby_desc", "created_at")
SELECT v.hobby_id::uuid, v.hobby_cat_id::uuid, NULL, v.hobby_name, v.hobby_desc, now()
FROM (VALUES
  ('d5000000-0000-4000-8000-000000000207', 'd5000000-0000-4000-8000-000000000103', 'Piano Playing', 'Practice partners, duets and swapping sheet music'),
  ('d5000000-0000-4000-8000-000000000208', 'd5000000-0000-4000-8000-000000000102', 'Basketball', 'Pickup games, shooting around and watching games together'),
  ('d5000000-0000-4000-8000-000000000209', 'd5000000-0000-4000-8000-000000000101', 'Studying for a Class', 'Study buddies, quiet focus sessions and exam prep'),
  ('d5000000-0000-4000-8000-000000000210', 'd5000000-0000-4000-8000-000000000101', 'Studying Black History', 'Exploring Black history through books, museums and talks'),
  ('d5000000-0000-4000-8000-000000000211', 'd5000000-0000-4000-8000-000000000101', 'Reading Black Authors', 'Book clubs and recommendations for works by Black writers'),
  ('d5000000-0000-4000-8000-000000000212', 'd5000000-0000-4000-8000-000000000101', 'Studying Conspiracy Theories', 'Digging into famous theories, where they came from and why they spread'),
  ('d5000000-0000-4000-8000-000000000213', 'd5000000-0000-4000-8000-000000000101', 'Studying Astrology', 'Birth charts, zodiac signs and the history of astrology'),
  ('d5000000-0000-4000-8000-000000000214', 'd5000000-0000-4000-8000-000000000101', 'Researching the History of Tarot', 'The origins of tarot decks, their art and how readings evolved')
) AS v (hobby_id, hobby_cat_id, hobby_name, hobby_desc)
WHERE EXISTS (SELECT 1 FROM "hobby_category" c WHERE c.hobby_cat_id = v.hobby_cat_id::uuid)
  AND NOT EXISTS (SELECT 1 FROM "hobby" h WHERE lower(h.hobby_name) = lower(v.hobby_name))
ON CONFLICT DO NOTHING;

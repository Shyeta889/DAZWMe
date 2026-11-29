# DAZWME Repository Version Control 

This package matches your latest **16-entity EER and horizontal schema rows**.
It does not use the older 9-table or 15-table scripts.

## Contents

- **sample_data/**: 16 numbered CSVs containing fictional, connected demo records.
- **empty_templates/**: the same 16 CSV headers with no sample rows. Fill these
  with your own data if you do not want the fictional examples.
- **01_create_tables.sql**: creates the matching tables, column types, primary keys,
  foreign keys, uniqueness rules and basic checks in the public schema.
- **02_check_import.sql**: checks subtype/membership/friendship consistency and
  expected demo row counts after import.

The conceptual entity **User** maps to **app_user** to avoid PostgreSQL's reserved
USER keyword. All remaining table names use lowercase snake_case.

## Import steps

1. Use a new development project, or a database without these table names. Open
   Supabase's **SQL Editor**, paste `01_create_tables.sql`, and run it once.
   It does not drop or overwrite existing tables. A name collision rolls back setup.
2. Extract the ZIP on your computer. In **Table Editor**, select the matching
   table, choose **Insert → Import Data from CSV**, and upload the CSV.
3. Import the files from **sample_data** in the numbered order below. The number
   is an import-order prefix, not part of the actual table name.
4. After all imports finish, run `02_check_import.sql` in SQL Editor.
   The first query should return no issues; the second shows expected row counts.

| Order | CSV | Target table | Sample rows |
| --- | --- | --- | --- |
| 01 | 01_app_user.csv | app_user | 6 |
| 02 | 02_hobby_category.csv | hobby_category | 3 |
| 03 | 03_hobby.csv | hobby | 6 |
| 04 | 04_user_profile.csv | user_profile | 6 |
| 05 | 05_user_availability.csv | user_availability | 6 |
| 06 | 06_user_hobby.csv | user_hobby | 12 |
| 07 | 07_notification.csv | notification | 6 |
| 08 | 08_friend_request.csv | friend_request | 4 |
| 09 | 09_friendship.csv | friendship | 2 |
| 10 | 10_user_block.csv | user_block | 1 |
| 11 | 11_conversation.csv | conversation | 4 |
| 12 | 12_conversation_participant.csv | conversation_participant | 12 |
| 13 | 13_message.csv | message | 8 |
| 14 | 14_direct_conversation.csv | direct_conversation | 2 |
| 15 | 15_group_conversation.csv | group_conversation | 2 |
| 16 | 16_message_attachment.csv | message_attachment | 3 |

Do not import both folders. The empty templates are alternatives to the demo files,
and must be populated before importing. Do not re-import sample rows into populated
tables: the existing primary keys will cause duplicate-key errors.

## Data conventions

- All sample people, messages and relationship records are fictional.
- IDs are fixed UUIDs. Preserve referenced IDs across files when editing data.
- CSV headers match the SQL columns exactly; there are no spreadsheet title rows.
- Files use UTF-8, comma delimiters and a header row. Commas inside values are quoted.
- Booleans are `true` / `false`; timestamps are ISO 8601 UTC.
- ZIP codes are text. The sample includes `02108` and `02109` to demonstrate
  leading zeros. Avoid saving through software that converts ZIP codes to numbers.
- Attachment URLs use the reserved `example.invalid` domain. They are placeholders,
  not uploaded files. Importing the CSV does not upload anything to Supabase Storage.
- Friendship pairs are stored canonically in ascending UUID order.
- Message's `(conversation_id, sender_id)` is a composite foreign key to
  ConversationParticipant, so an imported sender must belong to that conversation.
- Direct conversations have two members. The two group examples have three and five.

## What the setup does not do

CSV files contain rows and column names; they do **not** define primary keys,
foreign keys, data types or access policies. That is why the setup SQL is included.
Creating tables by automatic CSV inference alone is not equivalent to this schema.

`app_user` contains application records, not Supabase Auth accounts. These imports
do not create logins or passwords. Before connecting a real website, map verified
Supabase Auth identities to application users and implement the required RLS policies.
The setup enables RLS on every table with no client policies, so dashboard/admin
imports work while unauthenticated/authenticated client access remains denied.

The SQL is an import-stage schema. It enforces keys, references and basic value
checks, but full app behavior still requires transactional membership limits,
subtype completeness/disjointness, accepted-request-to-friendship checks, block
enforcement and privacy rules. The post-import query validates current data but
does not prevent future violations. Cross-table completeness checks are deliberately
not installed as triggers during separate parent/child CSV imports.

CSV contents were checked locally for duplicate keys, foreign-key references,
column types and the EER business rules represented in the samples. The setup SQL
and actual import have not been executed against your Supabase project.

[Supabase CSV import instructions](https://supabase.com/docs/guides/database/import-data)

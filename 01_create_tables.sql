-- DSWM latest 16-entity EER: import-stage table setup.
-- Run once in a NEW Supabase project/database before importing the numbered CSVs.
-- No tables are dropped. Existing name collisions cause the transaction to fail.
-- User maps to app_user (application records, NOT Supabase Auth login accounts).
-- RLS is enabled with no client policies: use the dashboard/owner for import.
-- This is schema setup, not a complete production backend.
begin;

create table public.app_user (
  user_id uuid not null,
  username text not null unique,
  email text not null unique,
  first_name text not null,
  last_name text not null,
  phone text,
  zip_code text not null,
  created_at timestamptz not null,
  primary key (user_id),
  check (zip_code ~ '^[0-9]{5}$')
);
alter table public.app_user enable row level security;

create table public.hobby_category (
  hobby_cat_id uuid not null,
  hobby_cat_name text not null unique,
  hobby_cat_desc text,
  primary key (hobby_cat_id)
);
alter table public.hobby_category enable row level security;

create table public.hobby (
  hobby_id uuid not null,
  hobby_cat_id uuid not null,
  user_id uuid,
  hobby_name text not null,
  hobby_desc text,
  created_at timestamptz not null,
  primary key (hobby_id),
  foreign key (hobby_cat_id) references public.hobby_category (hobby_cat_id),
  foreign key (user_id) references public.app_user (user_id)
);
alter table public.hobby enable row level security;

create table public.user_profile (
  user_id uuid not null,
  hobby_cat_id uuid,
  bio text,
  first_name_visible boolean not null,
  last_name_visible boolean not null,
  email_visible boolean not null,
  phone_visible boolean not null,
  zip_code_visible boolean not null,
  availability_visible boolean not null,
  friendship_visible boolean not null,
  updated_at timestamptz not null,
  primary key (user_id),
  foreign key (user_id) references public.app_user (user_id),
  foreign key (hobby_cat_id) references public.hobby_category (hobby_cat_id)
);
alter table public.user_profile enable row level security;

create table public.user_availability (
  user_id uuid not null,
  monday boolean not null,
  tuesday boolean not null,
  wednesday boolean not null,
  thursday boolean not null,
  friday boolean not null,
  saturday boolean not null,
  sunday boolean not null,
  primary key (user_id),
  foreign key (user_id) references public.app_user (user_id)
);
alter table public.user_availability enable row level security;

create table public.user_hobby (
  user_id uuid not null,
  hobby_id uuid not null,
  added_at timestamptz not null,
  primary key (user_id, hobby_id),
  foreign key (user_id) references public.app_user (user_id),
  foreign key (hobby_id) references public.hobby (hobby_id)
);
alter table public.user_hobby enable row level security;

create table public.notification (
  notification_id uuid not null,
  user_id uuid not null,
  notification_type text not null,
  notification_message text not null,
  silent_notification boolean not null,
  read_status text not null,
  created_at timestamptz not null,
  primary key (notification_id),
  foreign key (user_id) references public.app_user (user_id),
  check (read_status in ('unread','read'))
);
alter table public.notification enable row level security;

create table public.friend_request (
  f_request_id uuid not null,
  sender_id uuid not null,
  recipient_id uuid not null,
  f_request_status text not null,
  created_at timestamptz not null,
  primary key (f_request_id),
  foreign key (sender_id) references public.app_user (user_id),
  foreign key (recipient_id) references public.app_user (user_id),
  check (sender_id <> recipient_id),
  check (f_request_status in ('pending','accepted','declined'))
);
alter table public.friend_request enable row level security;

create table public.friendship (
  user_id uuid not null,
  friend_id uuid not null,
  f_request_id uuid not null unique,
  created_at timestamptz not null,
  primary key (user_id, friend_id),
  foreign key (user_id) references public.app_user (user_id),
  foreign key (friend_id) references public.app_user (user_id),
  foreign key (f_request_id) references public.friend_request (f_request_id),
  check (user_id < friend_id)
);
alter table public.friendship enable row level security;

create table public.user_block (
  blocker_id uuid not null,
  blocked_id uuid not null,
  created_at timestamptz not null,
  primary key (blocker_id, blocked_id),
  foreign key (blocker_id) references public.app_user (user_id),
  foreign key (blocked_id) references public.app_user (user_id),
  check (blocker_id <> blocked_id)
);
alter table public.user_block enable row level security;

create table public.conversation (
  conversation_id uuid not null,
  conversation_type text not null,
  created_at timestamptz not null,
  primary key (conversation_id),
  check (conversation_type in ('direct','group'))
);
alter table public.conversation enable row level security;

create table public.conversation_participant (
  conversation_id uuid not null,
  user_id uuid not null,
  primary key (conversation_id, user_id),
  foreign key (conversation_id) references public.conversation (conversation_id),
  foreign key (user_id) references public.app_user (user_id)
);
alter table public.conversation_participant enable row level security;

create table public.message (
  message_id uuid not null,
  conversation_id uuid not null,
  sender_id uuid not null,
  message_text text not null,
  sent_at timestamptz not null,
  primary key (message_id),
  foreign key (conversation_id, sender_id) references public.conversation_participant (conversation_id, user_id)
);
alter table public.message enable row level security;

create table public.direct_conversation (
  conversation_id uuid not null,
  matching_context text,
  primary key (conversation_id),
  foreign key (conversation_id) references public.conversation (conversation_id)
);
alter table public.direct_conversation enable row level security;

create table public.group_conversation (
  conversation_id uuid not null,
  group_name text not null,
  primary key (conversation_id),
  foreign key (conversation_id) references public.conversation (conversation_id)
);
alter table public.group_conversation enable row level security;

create table public.message_attachment (
  message_id uuid not null,
  attachment_no integer not null,
  file_url text not null,
  file_name text not null,
  content_type text not null,
  primary key (message_id, attachment_no),
  foreign key (message_id) references public.message (message_id),
  check (attachment_no > 0)
);
alter table public.message_attachment enable row level security;

create unique index ds_friend_request_pair_uq on public.friend_request
 (least(sender_id,recipient_id),greatest(sender_id,recipient_id));
commit;

-- The CSVs are loaded in separate dashboard transactions. Therefore cross-table
-- minimum member counts and total subtype participation are checked AFTER import,
-- not by a deferred constraint that would block loading parent CSVs first.
-- Run 02_check_import.sql when ALL 16 sample CSVs have been loaded.
-- Before app use implement transactional subtype completeness/disjointness,
-- conversation capacity (direct=2, group=3..5), request-to-friendship checks,
-- block enforcement, Supabase Auth identity mapping, and RLS policies.

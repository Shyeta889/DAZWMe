-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.app_user (
  user_id uuid NOT NULL,
  username text NOT NULL UNIQUE,
  email text NOT NULL UNIQUE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone text,
  zip_code text NOT NULL CHECK (zip_code ~ '^[0-9]{5}$'::text),
  created_at timestamp with time zone NOT NULL,
  CONSTRAINT app_user_pkey PRIMARY KEY (user_id)
);
CREATE TABLE public.hobby_category (
  hobby_cat_id uuid NOT NULL,
  hobby_cat_name text NOT NULL UNIQUE,
  hobby_cat_desc text,
  CONSTRAINT hobby_category_pkey PRIMARY KEY (hobby_cat_id)
);
CREATE TABLE public.hobby (
  hobby_id uuid NOT NULL,
  hobby_cat_id uuid NOT NULL,
  user_id uuid,
  hobby_name text NOT NULL,
  hobby_desc text,
  created_at timestamp with time zone NOT NULL,
  CONSTRAINT hobby_pkey PRIMARY KEY (hobby_id),
  CONSTRAINT hobby_hobby_cat_id_fkey FOREIGN KEY (hobby_cat_id) REFERENCES public.hobby_category(hobby_cat_id),
  CONSTRAINT hobby_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(user_id)
);
CREATE TABLE public.user_profile (
  user_id uuid NOT NULL,
  hobby_cat_id uuid,
  bio text,
  first_name_visible boolean NOT NULL,
  last_name_visible boolean NOT NULL,
  email_visible boolean NOT NULL,
  phone_visible boolean NOT NULL,
  zip_code_visible boolean NOT NULL,
  availability_visible boolean NOT NULL,
  friendship_visible boolean NOT NULL,
  updated_at timestamp with time zone NOT NULL,
  CONSTRAINT user_profile_pkey PRIMARY KEY (user_id),
  CONSTRAINT user_profile_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(user_id),
  CONSTRAINT user_profile_hobby_cat_id_fkey FOREIGN KEY (hobby_cat_id) REFERENCES public.hobby_category(hobby_cat_id)
);
CREATE TABLE public.user_availability (
  user_id uuid NOT NULL,
  monday boolean NOT NULL,
  tuesday boolean NOT NULL,
  wednesday boolean NOT NULL,
  thursday boolean NOT NULL,
  friday boolean NOT NULL,
  saturday boolean NOT NULL,
  sunday boolean NOT NULL,
  CONSTRAINT user_availability_pkey PRIMARY KEY (user_id),
  CONSTRAINT user_availability_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(user_id)
);
CREATE TABLE public.user_hobby (
  user_id uuid NOT NULL,
  hobby_id uuid NOT NULL,
  added_at timestamp with time zone NOT NULL,
  CONSTRAINT user_hobby_pkey PRIMARY KEY (user_id, hobby_id),
  CONSTRAINT user_hobby_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(user_id),
  CONSTRAINT user_hobby_hobby_id_fkey FOREIGN KEY (hobby_id) REFERENCES public.hobby(hobby_id)
);
CREATE TABLE public.notification (
  notification_id uuid NOT NULL,
  user_id uuid NOT NULL,
  notification_type text NOT NULL,
  notification_message text NOT NULL,
  silent_notification boolean NOT NULL,
  read_status text NOT NULL CHECK (read_status = ANY (ARRAY['unread'::text, 'read'::text])),
  created_at timestamp with time zone NOT NULL,
  CONSTRAINT notification_pkey PRIMARY KEY (notification_id),
  CONSTRAINT notification_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(user_id)
);
CREATE TABLE public.friend_request (
  f_request_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  f_request_status text NOT NULL CHECK (f_request_status = ANY (ARRAY['pending'::text, 'accepted'::text, 'declined'::text])),
  created_at timestamp with time zone NOT NULL,
  CONSTRAINT friend_request_pkey PRIMARY KEY (f_request_id),
  CONSTRAINT friend_request_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.app_user(user_id),
  CONSTRAINT friend_request_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES public.app_user(user_id)
);
CREATE TABLE public.friendship (
  user_id uuid NOT NULL,
  friend_id uuid NOT NULL,
  f_request_id uuid NOT NULL UNIQUE,
  created_at timestamp with time zone NOT NULL,
  CONSTRAINT friendship_pkey PRIMARY KEY (user_id, friend_id),
  CONSTRAINT friendship_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(user_id),
  CONSTRAINT friendship_friend_id_fkey FOREIGN KEY (friend_id) REFERENCES public.app_user(user_id),
  CONSTRAINT friendship_f_request_id_fkey FOREIGN KEY (f_request_id) REFERENCES public.friend_request(f_request_id)
);
CREATE TABLE public.user_block (
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamp with time zone NOT NULL,
  CONSTRAINT user_block_pkey PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_block_blocker_id_fkey FOREIGN KEY (blocker_id) REFERENCES public.app_user(user_id),
  CONSTRAINT user_block_blocked_id_fkey FOREIGN KEY (blocked_id) REFERENCES public.app_user(user_id)
);
CREATE TABLE public.conversation (
  conversation_id uuid NOT NULL,
  conversation_type text NOT NULL CHECK (conversation_type = ANY (ARRAY['direct'::text, 'group'::text])),
  created_at timestamp with time zone NOT NULL,
  CONSTRAINT conversation_pkey PRIMARY KEY (conversation_id)
);
CREATE TABLE public.conversation_participant (
  conversation_id uuid NOT NULL,
  user_id uuid NOT NULL,
  CONSTRAINT conversation_participant_pkey PRIMARY KEY (conversation_id, user_id),
  CONSTRAINT conversation_participant_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversation(conversation_id),
  CONSTRAINT conversation_participant_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(user_id)
);
CREATE TABLE public.message (
  message_id uuid NOT NULL,
  conversation_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  message_text text NOT NULL,
  sent_at timestamp with time zone NOT NULL,
  CONSTRAINT message_pkey PRIMARY KEY (message_id),
  CONSTRAINT message_conversation_id_sender_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversation_participant(conversation_id),
  CONSTRAINT message_conversation_id_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.conversation_participant(user_id)
);
CREATE TABLE public.direct_conversation (
  conversation_id uuid NOT NULL,
  matching_context text,
  CONSTRAINT direct_conversation_pkey PRIMARY KEY (conversation_id),
  CONSTRAINT direct_conversation_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversation(conversation_id)
);
CREATE TABLE public.group_conversation (
  conversation_id uuid NOT NULL,
  group_name text NOT NULL,
  CONSTRAINT group_conversation_pkey PRIMARY KEY (conversation_id),
  CONSTRAINT group_conversation_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversation(conversation_id)
);
CREATE TABLE public.message_attachment (
  message_id uuid NOT NULL,
  attachment_no integer NOT NULL CHECK (attachment_no > 0),
  file_url text NOT NULL,
  file_name text NOT NULL,
  content_type text NOT NULL,
  CONSTRAINT message_attachment_pkey PRIMARY KEY (message_id, attachment_no),
  CONSTRAINT message_attachment_message_id_fkey FOREIGN KEY (message_id) REFERENCES public.message(message_id)
);

// Netlify Database schema for DAZWMe.
// Tables and column names follow the Phase 2 design and the CSV files in
// /sample_data, so the seeded rows line up one-to-one with the sample dataset.
import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const appUser = pgTable("app_user", {
  userId: uuid("user_id").primaryKey().defaultRandom(),
  // Netlify Identity user ID. Null for the seeded sample users, who have no login.
  identityId: text("identity_id").unique(),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  // Contact details and address are private: they are never sent to other users.
  phone: text("phone"),
  streetAddress: text("street_address"),
  city: text("city"),
  state: text("state"),
  zipCode: text("zip_code"),
  // "sample" for rows from /sample_data, "signup" for people who joined through the app.
  source: text("source").notNull().default("signup"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// One row per customer who has logged in with Netlify Identity. It is saved the first
// time they log in (before they build a profile) and refreshed on every later visit.
// user_id links to their app_user row once they've built their profile.
export const customerAccount = pgTable(
  "customer_account",
  {
    identityId: text("identity_id").primaryKey(),
    email: text("email").notNull(),
    fullName: text("full_name").notNull().default(""),
    userId: uuid("user_id").references(() => appUser.userId, { onDelete: "set null" }),
    // When the Identity account was created (sign-up time).
    signedUpAt: timestamp("signed_up_at", { withTimezone: true }),
    firstLoginAt: timestamp("first_login_at", { withTimezone: true }).notNull().defaultNow(),
    // Updated each time they log in with their email and password (or confirm their email).
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }).notNull().defaultNow(),
    loginCount: integer("login_count").notNull().default(0),
    // Updated whenever they open the app while logged in, including saved sessions.
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("customer_account_email_idx").on(t.email), uniqueIndex("customer_account_user_idx").on(t.userId)],
);

export const hobbyCategory = pgTable("hobby_category", {
  hobbyCatId: uuid("hobby_cat_id").primaryKey().defaultRandom(),
  hobbyCatName: text("hobby_cat_name").notNull(),
  hobbyCatDesc: text("hobby_cat_desc"),
});

export const hobby = pgTable("hobby", {
  hobbyId: uuid("hobby_id").primaryKey().defaultRandom(),
  hobbyCatId: uuid("hobby_cat_id").notNull().references(() => hobbyCategory.hobbyCatId),
  userId: uuid("user_id").references(() => appUser.userId, { onDelete: "set null" }),
  hobbyName: text("hobby_name").notNull(),
  hobbyDesc: text("hobby_desc"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userProfile = pgTable("user_profile", {
  userId: uuid("user_id").primaryKey().references(() => appUser.userId, { onDelete: "cascade" }),
  hobbyCatId: uuid("hobby_cat_id").references(() => hobbyCategory.hobbyCatId),
  bio: text("bio").notNull().default(""),
  // Key of the profile photo in Netlify Blobs (the image itself is not stored in Postgres).
  photoKey: text("photo_key"),
  firstNameVisible: boolean("first_name_visible").notNull().default(true),
  lastNameVisible: boolean("last_name_visible").notNull().default(false),
  emailVisible: boolean("email_visible").notNull().default(false),
  phoneVisible: boolean("phone_visible").notNull().default(false),
  zipCodeVisible: boolean("zip_code_visible").notNull().default(false),
  availabilityVisible: boolean("availability_visible").notNull().default(true),
  friendshipVisible: boolean("friendship_visible").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// One row per free time slot: e.g. (user, 'saturday', 'morning').
// Morning = 8 am-12 pm, Afternoon = 12-5 pm, Night = 5-10 pm or later.
export const userAvailabilitySlot = pgTable(
  "user_availability_slot",
  {
    userId: uuid("user_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    dayOfWeek: text("day_of_week").notNull(),
    timeSlot: text("time_slot").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.dayOfWeek, t.timeSlot] }),
    index("user_availability_slot_day_slot_idx").on(t.dayOfWeek, t.timeSlot),
    check(
      "user_availability_slot_day_check",
      sql`${t.dayOfWeek} IN ('monday','tuesday','wednesday','thursday','friday','saturday','sunday')`,
    ),
    check("user_availability_slot_slot_check", sql`${t.timeSlot} IN ('morning','afternoon','night')`),
  ],
);

export const userHobby = pgTable(
  "user_hobby",
  {
    userId: uuid("user_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    hobbyId: uuid("hobby_id").notNull().references(() => hobby.hobbyId, { onDelete: "cascade" }),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.hobbyId] }), index("user_hobby_hobby_idx").on(t.hobbyId)],
);

// Both kinds of invite live here:
//   request_type = 'friend'  -> accept or decline; the sender may delete it after 3 days with no response.
//   request_type = 'hi_gem'  -> the first reply makes the pair friends; expires 7 days after sending.
// Hi Gems are never deleted, so they keep counting toward the sender's 3-per-month limit.
export const friendRequest = pgTable(
  "friend_request",
  {
    fRequestId: uuid("f_request_id").primaryKey().defaultRandom(),
    senderId: uuid("sender_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    // Set to null if the recipient deletes their account, so a used Hi Gem still counts for the sender.
    recipientId: uuid("recipient_id").references(() => appUser.userId, { onDelete: "set null" }),
    requestType: text("request_type").notNull().default("friend"),
    // pending | accepted | declined | expired
    fRequestStatus: text("f_request_status").notNull().default("pending"),
    // The Hi Gem greeting (empty for plain friend requests).
    message: text("message"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("friend_request_sender_idx").on(t.senderId),
    index("friend_request_recipient_idx").on(t.recipientId),
    // Only one open invite per pair of people, whoever sent it.
    uniqueIndex("friend_request_open_pair_idx")
      .on(sql`least(${t.senderId}, ${t.recipientId})`, sql`greatest(${t.senderId}, ${t.recipientId})`)
      .where(sql`${t.fRequestStatus} = 'pending'`),
    check("friend_request_type_check", sql`${t.requestType} IN ('friend','hi_gem')`),
    check("friend_request_status_check", sql`${t.fRequestStatus} IN ('pending','accepted','declined','expired')`),
  ],
);

export const conversation = pgTable("conversation", {
  conversationId: uuid("conversation_id").primaryKey().defaultRandom(),
  // direct | group
  conversationType: text("conversation_type").notNull().default("direct"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// A friend pair, stored once with the smaller user ID first.
export const friendship = pgTable(
  "friendship",
  {
    userId: uuid("user_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    friendId: uuid("friend_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    fRequestId: uuid("f_request_id").references(() => friendRequest.fRequestId, { onDelete: "set null" }),
    conversationId: uuid("conversation_id").references(() => conversation.conversationId, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.friendId] }),
    index("friendship_friend_idx").on(t.friendId),
    check("friendship_order_check", sql`${t.userId} < ${t.friendId}`),
  ],
);

export const conversationParticipant = pgTable(
  "conversation_participant",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.conversationId, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.conversationId, t.userId] }), index("conversation_participant_user_idx").on(t.userId)],
);

export const directConversation = pgTable("direct_conversation", {
  conversationId: uuid("conversation_id")
    .primaryKey()
    .references(() => conversation.conversationId, { onDelete: "cascade" }),
  matchingContext: text("matching_context"),
});

export const message = pgTable(
  "message",
  {
    messageId: uuid("message_id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.conversationId, { onDelete: "cascade" }),
    senderId: uuid("sender_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    messageText: text("message_text").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("message_conversation_sent_idx").on(t.conversationId, t.sentAt)],
);

export const notification = pgTable(
  "notification",
  {
    notificationId: uuid("notification_id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    // welcome | friend_request | friend_accepted | hi_gem | hi_gem_reply
    notificationType: text("notification_type").notNull(),
    notificationMessage: text("notification_message").notNull(),
    silentNotification: boolean("silent_notification").notNull().default(false),
    // read | unread
    readStatus: text("read_status").notNull().default("unread"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notification_user_created_idx").on(t.userId, t.createdAt)],
);

export const userBlock = pgTable(
  "user_block",
  {
    blockerId: uuid("blocker_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] })],
);

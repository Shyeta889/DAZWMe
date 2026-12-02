// Netlify Database schema for DAZWMe test data.
// Tables and column names mirror the CSV files in /sample_data so the
// seeded rows line up one-to-one with the sample dataset.
import { boolean, index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const appUser = pgTable("app_user", {
  userId: uuid("user_id").primaryKey().defaultRandom(),
  // Netlify Identity user ID. Null for the seeded sample users, who have no login.
  identityId: text("identity_id").unique(),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  zipCode: text("zip_code"),
  // "sample" for rows from /sample_data, "signup" for people who joined through the app.
  source: text("source").notNull().default("signup"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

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
  firstNameVisible: boolean("first_name_visible").notNull().default(true),
  lastNameVisible: boolean("last_name_visible").notNull().default(false),
  emailVisible: boolean("email_visible").notNull().default(false),
  phoneVisible: boolean("phone_visible").notNull().default(false),
  zipCodeVisible: boolean("zip_code_visible").notNull().default(false),
  availabilityVisible: boolean("availability_visible").notNull().default(true),
  friendshipVisible: boolean("friendship_visible").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userAvailability = pgTable("user_availability", {
  userId: uuid("user_id").primaryKey().references(() => appUser.userId, { onDelete: "cascade" }),
  monday: boolean("monday").notNull().default(false),
  tuesday: boolean("tuesday").notNull().default(false),
  wednesday: boolean("wednesday").notNull().default(false),
  thursday: boolean("thursday").notNull().default(false),
  friday: boolean("friday").notNull().default(false),
  saturday: boolean("saturday").notNull().default(false),
  sunday: boolean("sunday").notNull().default(false),
});

export const userHobby = pgTable(
  "user_hobby",
  {
    userId: uuid("user_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    hobbyId: uuid("hobby_id").notNull().references(() => hobby.hobbyId, { onDelete: "cascade" }),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.hobbyId] })],
);

export const friendRequest = pgTable(
  "friend_request",
  {
    fRequestId: uuid("f_request_id").primaryKey().defaultRandom(),
    senderId: uuid("sender_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    recipientId: uuid("recipient_id").notNull().references(() => appUser.userId, { onDelete: "cascade" }),
    // pending | accepted | declined
    fRequestStatus: text("f_request_status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("friend_request_sender_idx").on(t.senderId), index("friend_request_recipient_idx").on(t.recipientId)],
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

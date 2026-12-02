---
title: "DAZWMe (Do Awesome Zhit With Me): Phase 3 Report"
subtitle: "Connecting the website to the database"
author: "[Your name] · [Course] · [Date]"
---

# 1. Introduction

DAZWMe helps people find others nearby who share a hobby and are free at the same time. A member builds a
profile (address, hobbies and the time slots when they are free), searches for matches, sends a friend request
or a "Hi Gem" greeting, and chats with the people who become their friends.

Phase 2 designed the database. In Phase 3 the website is connected to that database, so every screen reads
from it and every change is saved to it. The site supports the three required operations:

| Required operation | Where it happens in the app |
|---|---|
| **Search record** | The Discover screen searches the database for matching members by hobby, ZIP code, day and time slot |
| **Add new record** | Signing up and building a profile, adding a hobby, sending a friend request or Hi Gem, sending a message |
| **Delete record** | Removing a hobby, deleting a friend request, deleting the whole account |

**Bonus (hosting):** the site is hosted online on Netlify at **https://dazwme-b4rr.netlify.app**.

# 2. System architecture

Module 8 uses XAMPP, which runs Apache (web server), PHP (server code) and MySQL (database) on one computer.
DAZWMe uses the same three-tier design, but every tier runs in the cloud instead of on a local machine:

| Tier | XAMPP (Module 8) | DAZWMe |
|---|---|---|
| Web server for HTML/CSS/JS | Apache | Netlify CDN (serves `front-end/`) |
| Server-side code | PHP scripts | TypeScript API on a Netlify Server (`netlify/server/index.ts`) |
| Database | MySQL / MariaDB | Netlify Database: managed PostgreSQL (`db/schema.ts`) |
| Database admin tool | phpMyAdmin | Netlify database dashboard and SQL migrations |
| Database driver | `mysqli` / PDO | Drizzle ORM (`db/index.ts`) |
| Log-in | PHP sessions | Netlify Identity |
| Uploaded files | Folder on disk | Netlify Blobs (profile photos) |

A request travels like this:

1. The browser loads `index.html`, `style.css` and `script.js`.
2. JavaScript calls the API with `fetch()`, for example `GET /api/matches?zip=10001&day=saturday`.
3. The server checks who is logged in, validates the input and runs SQL against PostgreSQL.
4. The server sends the result back as JSON, and JavaScript updates the page without reloading it.

This is the same flow as an HTML form posting to a PHP page that runs `mysqli_query()`. The difference is
that the page talks to the server in the background and only redraws the part that changed.

# 3. Database design

## 3.1 Tables

The database follows the Phase 2 design. Table and column names match the Phase 2 CSV templates
(`empty_templates/`), and the fictional sample data (`sample_data/`) is loaded by a seed migration.

| # | Table | Purpose | Primary key |
|---|---|---|---|
| 1 | `app_user` | A member: name, username, email, phone, street address, city, state, ZIP | `user_id` |
| 2 | `hobby_category` | Groups of hobbies (e.g. *Music and Arts*) | `hobby_cat_id` |
| 3 | `hobby` | One hobby (e.g. *Hiking*) inside a category | `hobby_id` |
| 4 | `user_profile` | Bio, photo, and privacy switches (one row per member) | `user_id` |
| 5 | `user_availability_slot` | One free time slot: day of week + morning / afternoon / night | (`user_id`, `day_of_week`, `time_slot`) |
| 6 | `user_hobby` | Which members do which hobbies (many-to-many) | (`user_id`, `hobby_id`) |
| 7 | `friend_request` | Friend requests and Hi Gems, with status and expiry | `f_request_id` |
| 8 | `friendship` | A pair of friends, stored once | (`user_id`, `friend_id`) |
| 9 | `conversation` | A chat thread | `conversation_id` |
| 10 | `conversation_participant` | Who is in each chat | (`conversation_id`, `user_id`) |
| 11 | `direct_conversation` | Extra details for one-to-one chats | `conversation_id` |
| 12 | `message` | One chat message | `message_id` |
| 13 | `notification` | Alerts such as "You have a new friend request" | `notification_id` |
| 14 | `user_block` | Members who have blocked each other | (`blocker_id`, `blocked_id`) |

The Phase 2 design also listed `group_conversation` and `message_attachment`. Group chats and attachments
are not part of this version, so those two tables were not created yet. `conversation.conversation_type`
already allows `'group'`, so they can be added later without changing the existing tables.

## 3.2 Relationships (entity-relationship summary)

| Relationship | Type | Foreign key |
|---|---|---|
| `hobby_category` → `hobby` | one-to-many | `hobby.hobby_cat_id` |
| `app_user` ↔ `hobby` | many-to-many through `user_hobby` | `user_hobby.user_id`, `user_hobby.hobby_id` |
| `app_user` → `user_profile` | one-to-one | `user_profile.user_id` |
| `app_user` → `user_availability_slot` | one-to-many | `user_availability_slot.user_id` |
| `app_user` → `friend_request` (as sender / recipient) | one-to-many (×2) | `sender_id`, `recipient_id` |
| `app_user` ↔ `app_user` | many-to-many through `friendship` | `user_id`, `friend_id` |
| `friend_request` → `friendship` | one-to-one (the accepted request) | `friendship.f_request_id` |
| `conversation` ↔ `app_user` | many-to-many through `conversation_participant` | `conversation_id`, `user_id` |
| `conversation` → `message` | one-to-many | `message.conversation_id` |
| `app_user` → `notification` | one-to-many | `notification.user_id` |

## 3.3 Keys, constraints and integrity rules

The database itself enforces these rules, so bad data is rejected even if a bug got past the website:

- **Primary keys** are UUIDs. Linking tables use **composite primary keys**, so the same hobby can't be
  added twice to one member and the same time slot can't be saved twice.
- **Unique constraints** on `app_user.username`, `app_user.email` and `app_user.identity_id`.
- **CHECK constraints** limit `day_of_week` to the seven days, `time_slot` to `morning`, `afternoon` or
  `night`, `request_type` to `friend` or `hi_gem`, and `f_request_status` to
  `pending`, `accepted`, `declined` or `expired`.
- **A partial unique index** allows only one open (pending) invite between any two people, whoever sent it.
- **`friendship` stores each pair once**: a CHECK makes `user_id < friend_id`, so A–B and B–A can't both exist.
- **Cascading deletes**: deleting a member automatically removes their profile, hobbies, time slots,
  friendships, sent invites and notifications (`ON DELETE CASCADE`). Hi Gems that member received are
  kept (`ON DELETE SET NULL`) so they still count toward the sender's monthly limit.
- **Indexes** on the columns the search uses (`user_hobby.hobby_id`, the day + slot pair, and the
  invite sender/recipient) keep searches fast as the data grows.

## 3.4 Normalization

The design is in third normal form. Hobbies and categories are stored once and referenced by ID. A member's
hobbies and free times are separate rows in linking tables, not comma-separated lists. Private contact data
(`app_user`) is kept apart from public profile settings (`user_profile`). Repeating groups from the
early design were also removed: a migration replaced the day-only availability table with the
day + time-slot table (`20261202084228_drop_day_only_availability`).

## 3.5 Creating and seeding the database

In XAMPP you create tables in phpMyAdmin or by importing a `.sql` file. Here the same SQL lives in
versioned migration files in `netlify/database/migrations/`. Netlify runs any new migration on each deploy:

| Migration | What it does |
|---|---|
| `20261202072050_create_test_data_tables` | `CREATE TABLE` statements for the Phase 2 design |
| `20261202072054_seed_sample_test_data` | `INSERT`s the fictional sample data from `sample_data/` |
| `20261202084124_add_slots_invites_and_chat` | Adds time slots, invites (Hi Gems) and chat tables |
| `20261202084140_seed_slots_friends_and_chats` | Sample time slots, friendships and messages |
| `20261202084228_drop_day_only_availability` | Removes the old day-only availability table |

The seeded data contains 6 sample members, 3 hobby categories, 6 hobbies, 14 member-hobby links, 23 free
time slots, 7 invites, 2 friendships and 4 chat messages.

# 4. Webpage design

The site is a single page (`front-end/index.html`) with several screens that JavaScript shows and hides:

| Screen | What the user can do |
|---|---|
| **Log in / Sign up** | Log in, create an account, reset a forgotten password, or open a read-only demo |
| **Build profile** | Enter name, address, phone, hobbies, optional photo, and pick free time slots on a 7 × 3 grid |
| **Discover** | Search for matches by hobby category, hobby, ZIP, nearby/exact area, day and time slot |
| **Requests** | See incoming and sent friend requests and Hi Gems; accept, decline, reply or delete |
| **Messages** | Chat with friends (only friends can message each other) |
| **Profile** | View and edit the profile, add or remove hobbies, change free times, delete the account |

The look uses Bootstrap 5 plus a custom forest-and-gems theme in `front-end/style.css`. Bootstrap Icons
are used for buttons and navigation. Forms show inline validation messages, and a small pop-up message
confirms every save or explains why an action was refused.

# 5. Responsive design

The site is built mobile-first and works from small phones (320 px wide) up to wide desktop screens.

**Viewport.** `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">`
makes phones render the page at their real width, and `viewport-fit=cover` with `env(safe-area-inset-bottom)`
keeps buttons clear of the iPhone home bar.

**Bootstrap grid.** Layout columns change with Bootstrap's breakpoints (sm 576 px, md 768 px, lg 992 px,
xl 1200 px). For example:

- The login screen is two columns on large screens (brand panel + form, `col-lg-6`). On phones and tablets
  the brand panel is hidden (`d-none d-lg-flex`) and the form fills the screen.
- The search filters are one per row on phones, two or three per row on tablets
  (`col-6 col-md-3`) and all in one row on desktops (`col-xl-2`).
- The profile form puts paired fields side by side from 576 px up (`col-sm-6`).

**Custom media queries** in `style.css` handle what the grid alone can't:

| Screen width | What changes |
|---|---|
| < 360 px | Bottom navigation labels get smaller so all tabs fit |
| < 380 px | Time-slot buttons drop their hour labels and keep just the slot name |
| < 576 px (phones) | Hobby category chips scroll sideways instead of wrapping; smaller headings, stat tiles and profile cover; login card padding shrinks |
| < 768 px | The 7-day availability grid turns into one row per day; Messages shows the chat list **or** the open chat, with a back button |
| ≥ 768 px (tablets+) | The chat list and the open chat sit side by side; the search box gets a fixed width |
| < 992 px | Navigation moves to a bottom tab bar, like a phone app (`d-lg-none`) |
| ≥ 992 px (desktop) | Navigation is in the top bar; extra bottom padding for the tab bar is removed |

**Fluid sizing.** Headings use `clamp()` so they scale smoothly with the screen width, for example
`font-size: clamp(1.9rem, 1.2rem + 2.8vw, 3.2rem)`. The chat window height uses `100dvh` so it fits the
visible screen on mobile browsers.

**Accessibility.** `prefers-reduced-motion` turns animations off for users who ask for that. Buttons have
visible focus outlines, and icon-only buttons have `aria-label`s.

# 6. Connecting the website to the database

## 6.1 Database connection

The server connects to PostgreSQL through Drizzle ORM. Netlify supplies the connection details to the
server automatically, so no password is written in the code (`db/index.ts`):

```ts
import { drizzle } from "drizzle-orm/netlify-db";
import * as schema from "./schema.ts";

export const db = drizzle({ schema });
```

This plays the same role as `mysqli_connect("localhost", "root", "", "dazwme")` in a XAMPP project.

## 6.2 From the web page to the server

The page calls the API with `fetch()` and gets JSON back (`front-end/script.js`):

```js
const data = await api(`/api/matches?${searchParams()}`);   // search
await api(`/api/me/hobbies/${id}`, { method: "POST" });     // add
await api(`/api/me/hobbies/${id}`, { method: "DELETE" });   // delete
```

## 6.3 From the server to the database

Each API route in `netlify/server/index.ts` checks the user's login, validates the input and runs SQL.
All values are sent as **bound parameters**, never pasted into the SQL text, which prevents SQL injection
(the equivalent of PHP prepared statements with `bind_param`).

## 6.4 API routes

| Method | Route | Database operation |
|---|---|---|
| GET | `/api/catalog` | `SELECT` hobby categories and hobbies |
| GET | `/api/matches` | **Search**: `SELECT … JOIN` across members, hobbies and time slots |
| POST | `/api/me` | **Add**: `INSERT` member, profile, hobbies and time slots |
| PUT | `/api/me` | `UPDATE` the profile |
| DELETE | `/api/me` | **Delete**: the account and everything tied to it |
| PUT | `/api/me/availability` | Replace free time slots (`DELETE` + `INSERT`) |
| POST | `/api/me/hobbies/:id` | **Add**: `INSERT INTO user_hobby` |
| DELETE | `/api/me/hobbies/:id` | **Delete**: `DELETE FROM user_hobby` |
| POST | `/api/friend-requests` | **Add**: `INSERT INTO friend_request` |
| POST | `/api/friend-requests/:id/accept` | `UPDATE` request, `INSERT` friendship + conversation |
| DELETE | `/api/friend-requests/:id` | **Delete**: `DELETE FROM friend_request` |
| POST | `/api/hi-gems` | **Add**: `INSERT INTO friend_request` (type `hi_gem`) |
| GET / POST | `/api/conversations/:id/messages` | `SELECT` / `INSERT INTO message` |
| GET | `/api/notifications` | `SELECT` notifications |

# 7. The three required operations

## 7.1 Search record

**In the app:** open **Discover**, enter a ZIP code, optionally pick a hobby, a day and a time slot, and
press **Search**. The results list each match with the hobbies and free times you share.

**Behind the scenes:** `GET /api/matches?zip=…&hobby=…&day=…&slot=…` runs one query that joins four tables.
A member is a match when they share a hobby, live in the same area (same first 3 ZIP digits, or the exact ZIP)
and are free in the same day and slot. Simplified:

```sql
SELECT u.user_id, u.username, u.first_name, p.bio,
       array_agg(DISTINCT uh.hobby_id)                       AS shared_hobbies,
       array_agg(DISTINCT s.day_of_week || ':' || s.time_slot) AS shared_slots
FROM app_user u
JOIN user_profile p           ON p.user_id = u.user_id
JOIN user_hobby uh            ON uh.user_id = u.user_id
JOIN user_availability_slot s ON s.user_id = u.user_id
WHERE u.user_id <> $me
  AND left(u.zip_code, 3) = left($zip, 3)           -- same area
  AND uh.hobby_id IN (SELECT hobby_id FROM user_hobby WHERE user_id = $me)
  AND s.day_of_week = $day AND s.time_slot = $slot  -- when a day/slot is picked
  AND NOT EXISTS (SELECT 1 FROM user_block b ...)   -- skip blocked members
GROUP BY u.user_id, p.user_id
ORDER BY count(DISTINCT uh.hobby_id) DESC
LIMIT 50;
```

Matches who share more hobbies and more free times are listed first. Contact details (address, phone,
email) are never sent back, only first name, last initial, bio and shared hobbies and times.

## 7.2 Add new record

**In the app:** sign up and fill in **Build profile**; or on **Profile** add a hobby; or on **Discover**
open a match and press **Friend request** or **Hi Gem**; or send a chat message to a friend.

**Behind the scenes:** building a profile (`POST /api/me`) inserts rows into `app_user`, `user_profile`,
`user_hobby` and `user_availability_slot` in one transaction, so a failure leaves nothing half-saved.
Adding a hobby runs:

```ts
await db.insert(userHobby).values({ userId, hobbyId }).onConflictDoNothing();
// INSERT INTO user_hobby (user_id, hobby_id) VALUES ($1, $2) ON CONFLICT DO NOTHING
```

The server checks the rules before inserting: a username can't be taken twice, only one open invite per
pair, and at most 3 Hi Gems per calendar month.

## 7.3 Delete record

**In the app:**

- **Remove a hobby:** on **Profile**, press the × on a hobby (you must keep at least one).
- **Delete a friend request:** on **Requests → Sent**, press **Delete**. This is allowed 3 days after sending
  if the other person hasn't answered. Hi Gems can't be taken back.
- **Delete the account:** on **Profile**, press **Delete account**, type `DELETE` and confirm.

**Behind the scenes:** removing a hobby runs

```ts
await db.delete(userHobby)
  .where(and(eq(userHobby.userId, userId), eq(userHobby.hobbyId, hobbyId)));
// DELETE FROM user_hobby WHERE user_id = $1 AND hobby_id = $2
```

Deleting an account runs in a transaction. It deletes the member's chats and the friend requests sent to
them, then `DELETE FROM app_user WHERE user_id = $1`. The `ON DELETE CASCADE` foreign keys then remove the
profile, hobbies, time slots, friendships and notifications automatically.

# 8. Security and data protection

- **Log-in** uses Netlify Identity (email + password, email confirmation, password reset). The server checks
  the login token on every request that reads or changes a member's data.
- **Members can only change their own data.** The server works out who you are from your login token, never
  from an ID sent by the page.
- **Private data stays private.** Street address, phone and email are never included in search results or
  shown to other members.
- **SQL injection** is prevented with bound parameters.
- **Cross-site requests** are refused: requests that change data must come from the site itself.
- **The read-only demo** lets visitors explore the sample data as the fictional user "Alex". Anything that
  would change data is refused, both on the page and on the server.

# 9. Hosting online (bonus)

The project is hosted on **Netlify**, a cloud platform comparable to Amazon AWS for this purpose.

- **Live site:** https://dazwme-b4rr.netlify.app
- The code is kept in a GitHub repository. Every change merged into the `main` branch is deployed
  automatically, and new database migrations are applied during the deploy.
- The static files are served from a global CDN with HTTPS. The API runs on Netlify's servers (US East),
  close to the PostgreSQL database.
- Each proposed change gets its own preview site and its own copy of the database, so changes can be
  tested without touching the live data.

# 10. Testing

| Test | Steps | Expected result |
|---|---|---|
| Search | Log in with a profile in ZIP `10001` (New York), search with no other filters | Sample members in the 100xx area who share a hobby and a free time slot are listed |
| Search filter | Pick a day and slot nobody is free in | "No one matches that search yet" message |
| Add | Sign up and build a profile | You land on Discover; your row appears in `app_user` |
| Add | Add a hobby on Profile | The hobby appears straight away and is still there after reloading |
| Delete | Remove a hobby (with 2 or more saved) | It disappears and stays gone after reloading |
| Delete rule | Try to remove your last hobby | Refused: "Keep at least one hobby so we can match you." |
| Delete | Delete the account | You are logged out; your profile no longer appears in other members' searches |
| Responsive | Resize the browser from 1400 px down to 360 px | Layout changes as described in section 5, with no sideways scrolling |
| Demo | Open the read-only demo and try to add a friend | Refused: "This demo is read-only." |

# 11. Conclusion

Phase 3 connected the DAZWMe website to the Phase 2 database. The site searches, adds and deletes records
in a PostgreSQL database through a server-side API, using the same three-tier structure as a XAMPP project.
The layout adapts from phones to desktops, and the project is hosted online, which meets the bonus requirement.

# Appendix: source code files

| File / folder | Contents |
|---|---|
| `front-end/index.html` | Page structure (all screens) |
| `front-end/style.css` | Theme and responsive media queries |
| `front-end/script.js` | Page logic and `fetch()` calls to the API |
| `netlify/server/index.ts` | API routes, validation and SQL queries |
| `db/schema.ts` | Database table definitions |
| `db/index.ts` | Database connection |
| `netlify/database/migrations/` | SQL that creates and seeds the database |
| `sample_data/`, `empty_templates/` | Phase 2 sample data and CSV templates |
| `netlify.toml`, `package.json`, `tsconfig.json`, `drizzle.config.ts` | Hosting and build configuration |

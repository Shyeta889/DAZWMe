---
title: "DAZWMe Phase 3: Video Recording Script"
subtitle: "About 5–7 minutes. Record your screen with your voice over it."
---

# Before you record

- **Use a real account, not the read-only demo.** The demo refuses every add and delete. Sign up
  beforehand with an address in ZIP **10001** (New York). That's the same area as the sample members, so
  the search finds matches.
- When you build that profile, pick at least **two hobbies**, including one the New York sample members have, such as
  **Reading** or **History**. Also tick a few free slots, such as **Saturday morning** and
  **Saturday afternoon**.
- Optional: have the database dashboard open in a second tab to show rows changing. In Netlify, open
  Manage and search for 'database'.
- Recorders: Windows **Xbox Game Bar** (Win + G), macOS **Shift + Cmd + 5**, or free **OBS Studio**.
  Close other tabs and turn off notifications first.

# Scene 1 · Introduction (≈ 30 s)

**Show:** the live site, https://dazwme-b4rr.netlify.app

**Say:** "This is DAZWMe, a site that helps you find people nearby who share your hobbies and are free at
the same time. It's hosted online on Netlify, which is the bonus part. The web page talks to a server API,
and the server stores everything in a PostgreSQL database built from our Phase 2 design."

# Scene 2 · Architecture and database (≈ 1 min)

**Show:** the report's architecture table, then `db/schema.ts` or the database dashboard.

**Say:** "It's the same three tiers as XAMPP. Instead of Apache, PHP and MySQL, we use Netlify's web server,
a TypeScript API and PostgreSQL. The database has fourteen tables. `app_user` holds members, `hobby` and
`hobby_category` hold hobbies, `user_hobby` links members to hobbies, and `user_availability_slot` stores
each free time slot. Primary keys, foreign keys with cascading deletes and CHECK constraints keep the data
valid."

# Scene 3 · Log in (≈ 30 s)

**Do:** log in with your test account.

**Say:** "Log-in uses Netlify Identity. After I log in, every request the page sends carries my login token,
so the server knows who I am."

# Scene 4 · SEARCH a record (≈ 1 min)

**Do:** on **Discover**, enter ZIP **10001**, then press **Search**. Next, pick a hobby, set the day to
**Saturday** and the slot to **Morning**, and search again.

**Say:** "This is the search operation. The page calls `GET /api/matches`, and the server runs one SQL query
that joins members, hobbies and time slots. A match must share a hobby, live in the same area and be free at
the same time. When I narrow it to Saturday morning, the results change because the query filters on day
and time slot."

**Show (optional):** the search query in the report, section 7.1.

# Scene 5 · ADD a record (≈ 1 min 15 s)

**Do:**

1. Go to **Profile** and add a new hobby. Reload the page to show it's still there.
2. Go back to **Discover**, open a match and press **Friend request**. Open **Requests → Sent** to show it.

**Say:** "Now adding records. Adding a hobby runs an `INSERT INTO user_hobby`. It's still there after I reload,
so it's saved in the database, not just on the page. Sending a friend request inserts a row into the
`friend_request` table, which shows up under Sent."

**Show (optional):** refresh the `user_hobby` or `friend_request` table in the database dashboard to show
the new row.

# Scene 6 · DELETE a record (≈ 1 min)

**Do:**

1. On **Profile**, press the **×** on the hobby you just added. Reload to show it's gone.
2. Optional: press × on your last remaining hobby to show the rule: "Keep at least one hobby so we can match you."

**Say:** "This is the delete operation. Removing a hobby runs `DELETE FROM user_hobby` for that member and
hobby. The server also enforces rules, so I can't remove my last hobby because I couldn't be matched.
Members can also delete a friend request after three days with no answer, or delete their whole account.
Deleting an account cascades to their profile, hobbies, time slots and friendships through the foreign keys."

**Tip:** don't delete your account on camera unless you've finished every other scene. If you do, show it
last, from **Profile → Delete account**, typing `DELETE`.

# Scene 7 · Responsive design (≈ 1 min)

**Do:** open the browser's device toolbar (Chrome: F12, then Ctrl + Shift + M, or Cmd + Shift + M on a Mac).
Switch between **iPhone**, **iPad** and a full-width desktop. Show the Discover filters, the bottom tab bar
and Messages.

**Say:** "The layout is responsive. It uses Bootstrap's grid and our own media queries. On a phone, navigation
moves to a bottom tab bar, the search filters stack, the hobby chips scroll sideways and the weekly
availability grid becomes one row per day. In Messages, a phone shows either the chat list or the chat,
while a tablet or desktop shows both side by side."

# Scene 8 · Wrap-up (≈ 20 s)

**Say:** "To sum up, the website is connected to our Phase 2 database and supports searching, adding and
deleting records. It's responsive from phones to desktops, and it's hosted online on Netlify. Thanks for watching."

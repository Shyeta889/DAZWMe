// DAZWMe API (Netlify Server), backed by Netlify Database.
// People log in with Netlify Identity, build a profile, then search for matches
// who share a hobby, live in the same area and are free in the same time slot.
// Every rule below is checked here on the server, so the page can't skip them.
//
// Profile
//   GET    /api/catalog                          hobby categories + hobbies (public)
//   POST   /api/session                          record a fresh log-in in customer_account
//   GET    /api/me                               my record, profile status and Hi Gem allowance
//   POST   /api/me                               build my profile (join)
//   PUT    /api/me                               edit my profile
//   DELETE /api/me                               delete my account and everything tied to it
//   PUT    /api/me/availability                  replace my free time slots
//   POST   /api/me/hobbies/:hobbyId              add a hobby
//   DELETE /api/me/hobbies/:hobbyId              remove a hobby
//   POST   /api/me/photo                         upload a profile photo (stored in Netlify Blobs)
//   DELETE /api/me/photo                         remove my photo
//   GET    /api/photos/:key                      serve a profile photo
// Search
//   GET    /api/matches?hobby=&zip=&area=&day=&slot=   database search for matches
// Invites
//   GET    /api/invites                          incoming + sent friend requests and Hi Gems
//   POST   /api/friend-requests                  send a friend request
//   POST   /api/friend-requests/:id/accept       accept (makes you friends + opens a chat)
//   POST   /api/friend-requests/:id/decline      decline
//   DELETE /api/friend-requests/:id              delete my request (only after 3 days with no response)
//   POST   /api/hi-gems                          send a Hi Gem (3 per calendar month)
//   POST   /api/hi-gems/:id/reply                reply (makes you friends + opens a chat)
// Messages (friends only)
//   GET    /api/conversations
//   GET    /api/conversations/:id/messages?after=
//   POST   /api/conversations/:id/messages
// Notifications
//   GET    /api/notifications
//   POST   /api/notifications/read
//
// Read-only demo: GET requests with ?demo=1 and no login act as the sample user Alex
// and only ever show the fictional sample users.
// Imports the tools for storing photos, handling web requests and working with the database.
import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/server";
import { and, desc, eq, gte, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import {
  appUser,
  conversation,
  customerAccount,
  conversationParticipant,
  db,
  directConversation,
  friendRequest,
  friendship,
  hobby,
  hobbyCategory,
  message,
  notification,
  userAvailabilitySlot,
  userBlock,
  userHobby,
  userProfile,
} from "../../db/index.ts";

// Directs all web requests starting with /api/ to this backend.
export const config: Config = { path: "/api/*" };

/* ---------- Constants ---------- */

// Lists the valid days and time slots used throughout the app.
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const SLOTS = ["morning", "afternoon", "night"] as const;
type Day = (typeof DAYS)[number];
type Slot = (typeof SLOTS)[number];

// Sets the rules for Hi Gems, friend requests and photo uploads.
const HI_GEM_LIMIT = 3; // per calendar month (UTC)
const HI_GEM_TTL_DAYS = 7; // a Hi Gem expires after 7 days with no reply
const REQUEST_DELETE_AFTER_DAYS = 3; // a friend request can be deleted after 3 days with no response
const DAY_MS = 86_400_000;
const DEMO_USER_ID = "d5000000-0000-4000-8000-000000000001"; // Alex, from sample_data
const PHOTO_MAX_BYTES = 2_000_000;

// Allows database operations to use either the main connection or a transaction.
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Exec = typeof db | Tx;

// Stores an error message along with its HTTP status code.
class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Returns data to the front end as JSON and prevents caching.
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

// Run a raw SQL query (values are always sent as parameters, never pasted into the SQL text).
async function rows<T>(exec: Exec, query: SQL): Promise<T[]> {
  const result = (await exec.execute(query)) as unknown as { rows?: T[] } | T[];
  return Array.isArray(result) ? result : (result.rows ?? []);
}

// Creates a photo URL and opens the storage area for profile photos.
const photoUrl = (key: string | null | undefined) => (key ? `/api/photos/${key}` : null);
const photos = () => getStore("profile-photos");

/* ---------- Auth: verify the Netlify Identity token ---------- */

// Describes the information returned for a logged-in user.
interface IdentityUser {
  id: string;
  email: string;
  name: string;
  createdAt: Date | null;
}

// Short-lived cache so each request doesn't re-verify the same token.
const tokenCache = new Map<string, { user: IdentityUser; until: number }>();

// Reads the login token from the request header or cookie.
function readToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)nf_jwt=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

// Where this site's Identity service lives. Use the address the platform hands
// the runtime when there is one, otherwise the site's own origin.
function identityUrl(req: Request): URL {
  const platformUrl = (globalThis as { netlifyIdentityContext?: { url?: string } }).netlifyIdentityContext?.url;
  if (platformUrl) {
    try {
      return new URL(platformUrl.replace(/\/+$/, "") + "/user");
    } catch {
      // Fall through to the site's own origin.
    }
  }
  return new URL("/.netlify/identity/user", req.url);
}

// Returns the Identity user for a token, or null if Identity rejects the token.
// Throws 503 if the check can't reach Identity at all, so the page doesn't
// mistake that for an expired session.
async function fetchIdentityUser(req: Request, token: string): Promise<Record<string, any> | null> {
  const url = identityUrl(req);
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, Accept: "application/json" };
  // When the site is private (Netlify team login), this check goes back through the
  // same gate the visitor already passed. Pass along the visitor's own cookies,
  // which carry that team-login session, so the gate lets it through. Only to
  // this site's own origin.
  const cookie = req.headers.get("cookie");
  if (cookie && url.origin === new URL(req.url).origin) headers.Cookie = cookie;

  let res: Response;
  try {
    res = await fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(8000) });
  } catch (err) {
    console.error("Identity check failed: couldn't reach", url.origin, err);
    throw new HttpError(503, "We couldn't check your log-in right now. Please try again in a moment.");
  }

  const isJson = (res.headers.get("content-type") ?? "").includes("application/json");
  if (res.ok && isJson) return await res.json();
  // Identity itself answers in JSON when a token is expired, forged or for a deleted user.
  if (isJson && res.status >= 400 && res.status < 500) return null;

  // Anything else (an HTML "log in with Netlify" page, a redirect, a 5xx) means
  // something in front of Identity blocked the check, not that the token is bad.
  console.error(
    `Identity check blocked: ${url.origin}${url.pathname} answered ${res.status} (${res.headers.get("content-type") ?? "no content type"}). ` +
      "If the site is private or password-protected, make it public so the server can verify log-ins.",
  );
  throw new HttpError(503, "We couldn't check your log-in right now. Please try again in a moment.");
}

// Checks the login token and temporarily remembers verified users.
async function currentIdentity(req: Request): Promise<IdentityUser | null> {
  const token = readToken(req);
  if (!token) return null;

  const cached = tokenCache.get(token);
  if (cached && cached.until > Date.now()) return cached.user;

  // Ask this site's Identity service who the token belongs to. It rejects
  // expired or forged tokens, so no signing secret is needed here.
  const data = await fetchIdentityUser(req, token);
  if (!data?.id || !data?.email) return null;

  const user: IdentityUser = {
    id: data.id,
    email: String(data.email).toLowerCase(),
    name: String(data.user_metadata?.full_name ?? "").trim().slice(0, 200),
    createdAt: data.created_at && !Number.isNaN(Date.parse(data.created_at)) ? new Date(data.created_at) : null,
  };
  if (tokenCache.size > 500) tokenCache.clear();
  tokenCache.set(token, { user, until: Date.now() + 60_000 });
  return user;
}

// Stops the request if the user is not logged in.
async function requireIdentity(req: Request): Promise<IdentityUser> {
  const identity = await currentIdentity(req);
  if (!identity) throw new HttpError(401, "Please log in first.");
  return identity;
}

// Finds the profile ID connected to the login account.
async function memberId(identity: IdentityUser): Promise<string | null> {
  const [u] = await db.select({ id: appUser.userId }).from(appUser).where(eq(appUser.identityId, identity.id)).limit(1);
  return u?.id ?? null;
}

interface Viewer {
  userId: string;
  demo: boolean;
}

// Who is asking. Logged-in members act as themselves; read-only GETs with ?demo=1 act as Alex.
// Identifies the logged-in user or allows the sample user for permitted demo requests.
async function viewer(req: Request, { allowDemo = false } = {}): Promise<Viewer> {
  const identity = await currentIdentity(req);
  if (identity) {
    const id = await memberId(identity);
    if (!id) throw new HttpError(409, "Build your profile first.");
    return { userId: id, demo: false };
  }
  if (allowDemo && req.method === "GET" && new URL(req.url).searchParams.get("demo") === "1") {
    return { userId: DEMO_USER_ID, demo: true };
  }
  throw new HttpError(401, "Please log in first.");
}

// Returns the ID of the member making the request.
async function member(req: Request): Promise<string> {
  return (await viewer(req)).userId;
}

// Writes are authenticated by cookie, so only accept same-origin requests.
function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) throw new HttpError(403, "Cross-site request refused.");
}

// Checks the request origin and requires JSON data.
function assertSameOriginJson(req: Request) {
  assertSameOrigin(req);
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    throw new HttpError(415, "Send JSON.");
  }
}

// Reads JSON sent by the front end and rejects invalid data.
async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    /* fall through */
  }
  throw new HttpError(400, "Invalid JSON body.");
}

/* ---------- Validation helpers ---------- */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Removes extra spaces and checks whether text meets the field requirements.
function cleanText(value: unknown, field: string, { min = 0, max = 100, required = false } = {}): string {
  const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (required && !text) throw new HttpError(400, `${field} is required.`);
  if (text && text.length < min) throw new HttpError(400, `${field} must be at least ${min} characters.`);
  if (text.length > max) throw new HttpError(400, `${field} must be ${max} characters or fewer.`);
  return text;
}

// Keeps line breaks (for chat messages and greetings).
function cleanMessage(value: unknown, field: string, max: number): string {
  const text = typeof value === "string" ? value.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : "";
  if (!text) throw new HttpError(400, `${field} can't be empty.`);
  if (text.length > max) throw new HttpError(400, `${field} must be ${max} characters or fewer.`);
  return text;
}

// Checks that an ID follows the expected UUID format.
function cleanUuid(value: unknown, what = "record"): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) throw new HttpError(400, `That ${what} ID isn't valid.`);
  return value.toLowerCase();
}

// Checks that the ZIP code is in a valid format.
function cleanZip(value: unknown, required = true): string {
  const zip = typeof value === "string" ? value.trim() : "";
  if (!zip && !required) return "";
  if (!/^\d{5}(-\d{4})?$/.test(zip)) throw new HttpError(400, "Enter a 5-digit ZIP code.");
  return zip;
}

// Checks the phone number format and number of digits.
function cleanPhone(value: unknown): string {
  const phone = cleanText(value, "Phone number", { required: true, max: 25 });
  const digits = phone.replace(/\D/g, "");
  if (!/^[+()\-.\s0-9]+$/.test(phone) || digits.length < 10 || digits.length > 15) {
    throw new HttpError(400, "Enter a phone number with at least 10 digits.");
  }
  return phone;
}

// Checks whether a day or time slot is in the allowed list.
const isDay = (v: unknown): v is Day => DAYS.includes(v as Day);
const isSlot = (v: unknown): v is Slot => SLOTS.includes(v as Slot);

// Slots arrive as ["saturday:morning", ...].
function cleanSlots(value: unknown): { dayOfWeek: Day; timeSlot: Slot }[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: { dayOfWeek: Day; timeSlot: Slot }[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const [day, slot] = item.split(":");
    if (!isDay(day) || !isSlot(slot) || seen.has(item)) continue;
    seen.add(item);
    out.push({ dayOfWeek: day, timeSlot: slot });
  }
  return out;
}

// Removes invalid and duplicate hobby IDs and checks that the hobbies exist.
async function cleanHobbyIds(value: unknown): Promise<string[]> {
  if (!Array.isArray(value)) return [];
  const ids = [...new Set(value.filter((v): v is string => typeof v === "string" && UUID_RE.test(v)))].slice(0, 50);
  if (!ids.length) return [];
  const found = await db.select({ id: hobby.hobbyId }).from(hobby).where(inArray(hobby.hobbyId, ids));
  return found.map((h) => h.id);
}

// Checks the personal information submitted in the profile form.
function cleanProfile(body: Record<string, unknown>) {
  const firstName = cleanText(body.firstName, "First name", { required: true, max: 50 });
  const lastName = cleanText(body.lastName, "Last name", { required: true, max: 50 });
  const phone = cleanPhone(body.phone);
  const streetAddress = cleanText(body.streetAddress, "Street address", { required: true, min: 3, max: 100 });
  const city = cleanText(body.city, "City", { required: true, max: 60 });
  const state = cleanText(body.state, "State", { required: true, min: 2, max: 30 });
  const zipCode = cleanZip(body.zipCode);
  const bio = cleanText(body.bio, "Bio", { max: 280 });
  return { firstName, lastName, phone, streetAddress, city, state, zipCode, bio };
}

/* ---------- Shared queries ---------- */

// Finds the start of this month and the start of next month in UTC.
function monthWindow(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, next };
}

// Counts Hi Gems already sent this month and calculates how many remain.
async function hiGemAllowance(exec: Exec, userId: string) {
  const { start, next } = monthWindow();
  const [{ used }] = await exec
    .select({ used: sql<number>`count(*)::int` })
    .from(friendRequest)
    .where(
      and(eq(friendRequest.senderId, userId), eq(friendRequest.requestType, "hi_gem"), gte(friendRequest.createdAt, start)),
    );
  return { limit: HI_GEM_LIMIT, used, remaining: Math.max(0, HI_GEM_LIMIT - used), resetsAt: next.toISOString() };
}

// Hi Gems with no reply after 7 days are marked expired. Run before anything reads invites.
async function expireHiGems() {
  await db
    .update(friendRequest)
    .set({ fRequestStatus: "expired" })
    .where(
      and(
        eq(friendRequest.requestType, "hi_gem"),
        eq(friendRequest.fRequestStatus, "pending"),
        lt(friendRequest.expiresAt, sql`now()`),
      ),
    );
}

// Checks whether the member has supplied the required profile details.
async function profileStatus(userId: string) {
  const [[u], [{ hobbies }], [{ slots }]] = await Promise.all([
    db.select().from(appUser).where(eq(appUser.userId, userId)).limit(1),
    db.select({ hobbies: sql<number>`count(*)::int` }).from(userHobby).where(eq(userHobby.userId, userId)),
    db.select({ slots: sql<number>`count(*)::int` }).from(userAvailabilitySlot).where(eq(userAvailabilitySlot.userId, userId)),
  ]);
  const missing: string[] = [];
  if (!u?.phone) missing.push("phone number");
  if (!u?.streetAddress || !u?.city || !u?.state) missing.push("address");
  if (!u?.zipCode) missing.push("ZIP code");
  if (!hobbies) missing.push("at least one hobby");
  if (!slots) missing.push("at least one free time slot");
  return { complete: missing.length === 0, missing };
}

// Stops certain actions until the required profile information is complete.
async function requireComplete(userId: string) {
  const status = await profileStatus(userId);
  if (!status.complete) throw new HttpError(409, `Finish your profile first: add your ${status.missing.join(", ")}.`);
}

// Checks whether either person has blocked the other.
async function isBlocked(exec: Exec, a: string, b: string) {
  const [hit] = await exec
    .select({ x: userBlock.blockerId })
    .from(userBlock)
    .where(
      or(
        and(eq(userBlock.blockerId, a), eq(userBlock.blockedId, b)),
        and(eq(userBlock.blockerId, b), eq(userBlock.blockedId, a)),
      ),
    )
    .limit(1);
  return Boolean(hit);
}

// Sorts two IDs so a friendship can be looked up in a consistent order.
const pair = (a: string, b: string) => (a < b ? [a, b] : [b, a]);

// Searches the friendship table for an existing connection.
async function areFriends(exec: Exec, a: string, b: string) {
  const [lo, hi] = pair(a, b);
  const [f] = await exec
    .select({ c: friendship.conversationId })
    .from(friendship)
    .where(and(eq(friendship.userId, lo), eq(friendship.friendId, hi)))
    .limit(1);
  return f ?? null;
}

/* ---------- Catalog ---------- */

// Retrieves hobby categories, hobbies and counts of members who saved them.
async function catalog() {
  const [categories, hobbies] = await Promise.all([
    db.select().from(hobbyCategory).orderBy(hobbyCategory.hobbyCatName),
    db
      .select({
        id: hobby.hobbyId,
        cat: hobby.hobbyCatId,
        name: hobby.hobbyName,
        desc: hobby.hobbyDesc,
        fans: sql<number>`(SELECT count(*)::int FROM user_hobby uh WHERE uh.hobby_id = ${hobby.hobbyId})`,
      })
      .from(hobby)
      .orderBy(hobby.createdAt, hobby.hobbyName),
  ]);
  return {
    categories: categories.map((c) => ({ id: c.hobbyCatId, name: c.hobbyCatName, desc: c.hobbyCatDesc ?? "" })),
    hobbies: hobbies.map((h) => ({ ...h, desc: h.desc ?? "" })),
    slots: {
      morning: "8 am – 12 pm",
      afternoon: "12 pm – 5 pm",
      night: "5 pm – 10 pm or later",
    },
  };
}

/* ---------- Customer accounts ---------- */

// Save (or refresh) the customer_account row for whoever is logged in. Runs on every
// GET /api/me, so a customer is in the database from their very first log-in, even
// before they build a profile. `login: true` also counts it as a new log-in.
async function recordCustomer(identity: IdentityUser, { login = false } = {}) {
  const userId = await memberId(identity);
  const now = new Date();
  await db
    .insert(customerAccount)
    .values({
      identityId: identity.id,
      email: identity.email,
      fullName: identity.name,
      userId,
      signedUpAt: identity.createdAt,
      firstLoginAt: now,
      lastLoginAt: now,
      loginCount: 1,
      lastSeenAt: now,
    })
    .onConflictDoUpdate({
      target: customerAccount.identityId,
      set: {
        email: identity.email,
        // Keep a saved name if Identity doesn't have one.
        fullName: identity.name ? identity.name : sql`${customerAccount.fullName}`,
        userId,
        signedUpAt: sql`coalesce(${customerAccount.signedUpAt}, excluded.signed_up_at)`,
        lastSeenAt: now,
        ...(login ? { lastLoginAt: now, loginCount: sql`${customerAccount.loginCount} + 1` } : {}),
      },
    });
}

// Retrieves the login history and profile status for a customer.
async function customerRecord(identityId: string) {
  const [c] = await db.select().from(customerAccount).where(eq(customerAccount.identityId, identityId)).limit(1);
  return c
    ? {
        email: c.email,
        name: c.fullName,
        signedUpAt: c.signedUpAt,
        firstLoginAt: c.firstLoginAt,
        lastLoginAt: c.lastLoginAt,
        loginCount: c.loginCount,
        profileBuilt: c.userId !== null,
      }
    : null;
}

/* ---------- Me ---------- */

// Collects a member’s profile, saved hobbies and available times from several tables.
async function meById(userId: string) {
  const [[u], [p], saved, slots, allowance, status] = await Promise.all([
    db.select().from(appUser).where(eq(appUser.userId, userId)).limit(1),
    db.select().from(userProfile).where(eq(userProfile.userId, userId)).limit(1),
    db.select({ hobbyId: userHobby.hobbyId }).from(userHobby).where(eq(userHobby.userId, userId)).orderBy(userHobby.addedAt),
    db
      .select({ day: userAvailabilitySlot.dayOfWeek, slot: userAvailabilitySlot.timeSlot })
      .from(userAvailabilitySlot)
      .where(eq(userAvailabilitySlot.userId, userId)),
    hiGemAllowance(db, userId),
    profileStatus(userId),
  ]);
  if (!u) throw new HttpError(404, "Profile not found.");
  return {
    joined: true,
    email: u.email,
    complete: status.complete,
    missing: status.missing,
    hiGems: allowance,
    user: {
      id: u.userId,
      username: u.username,
      first: u.firstName,
      last: u.lastName,
      phone: u.phone ?? "",
      streetAddress: u.streetAddress ?? "",
      city: u.city ?? "",
      state: u.state ?? "",
      zip: u.zipCode ?? "",
      bio: p?.bio ?? "",
      photoUrl: photoUrl(p?.photoKey),
      source: u.source,
      joinedAt: u.createdAt,
      hobbies: saved.map((s) => s.hobbyId),
      slots: slots.map((s) => `${s.day}:${s.slot}`),
    },
  };
}

// Returns the current member’s details or the sample profile in demo mode.
async function getMe(req: Request) {
  const identity = await currentIdentity(req);
  if (!identity) {
    const v = await viewer(req, { allowDemo: true }); // throws 401 unless ?demo=1
    return { ...(await meById(v.userId)), demo: true };
  }
  await recordCustomer(identity);
  const id = await memberId(identity);
  if (!id) return { joined: false, email: identity.email, name: identity.name };
  return { ...(await meById(id)), demo: false };
}

// Validates a new profile and adds the related records to the database.
async function joinProfile(identity: IdentityUser, body: Record<string, unknown>) {
  if (await memberId(identity)) throw new HttpError(409, "You've already built your profile.");

  const username = cleanText(body.username, "Username", { required: true, min: 3, max: 30 }).toLowerCase();
  if (!/^[a-z0-9_]+$/.test(username)) throw new HttpError(400, "Usernames can only use letters, numbers and underscores.");
  const profile = cleanProfile(body);
  const hobbyIds = await cleanHobbyIds(body.hobbies);
  if (!hobbyIds.length) throw new HttpError(400, "Pick at least one hobby.");
  const slots = cleanSlots(body.slots);
  if (!slots.length) throw new HttpError(400, "Pick at least one time slot when you're free.");

  const [clash] = await db
    .select({ username: appUser.username })
    .from(appUser)
    .where(or(eq(appUser.username, username), eq(appUser.email, identity.email)))
    .limit(1);
  if (clash?.username === username) throw new HttpError(409, "That username is taken. Try another.");
  if (clash) throw new HttpError(409, "That email already has a profile.");

  // Uses a transaction so related database changes succeed together or are rolled back.
  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(appUser)
      .values({
        identityId: identity.id,
        username,
        email: identity.email,
        firstName: profile.firstName,
        lastName: profile.lastName,
        phone: profile.phone,
        streetAddress: profile.streetAddress,
        city: profile.city,
        state: profile.state,
        zipCode: profile.zipCode,
        source: "signup",
      })
      .returning({ id: appUser.userId });
    await tx.insert(userProfile).values({ userId: created.id, bio: profile.bio });
    await tx.insert(userAvailabilitySlot).values(slots.map((s) => ({ userId: created.id, ...s })));
    await tx.insert(userHobby).values(hobbyIds.map((hobbyId) => ({ userId: created.id, hobbyId })));
    // Link the customer's login record to the profile they just built.
    await tx
      .insert(customerAccount)
      .values({ identityId: identity.id, email: identity.email, fullName: identity.name, userId: created.id, signedUpAt: identity.createdAt, loginCount: 1 })
      .onConflictDoUpdate({ target: customerAccount.identityId, set: { userId: created.id, email: identity.email } });
    await tx.insert(notification).values({
      userId: created.id,
      notificationType: "welcome",
      notificationMessage: `Welcome to DAZWMe, ${profile.firstName}! Your matches are ready on the People page.`,
    });
  });
}

// Validates and updates an existing profile.
async function updateProfile(userId: string, body: Record<string, unknown>) {
  const profile = cleanProfile(body);
  // Hobbies and slots are optional here; when sent (finishing an older profile) they replace the saved ones.
  const hobbyIds = Array.isArray(body.hobbies) ? await cleanHobbyIds(body.hobbies) : null;
  if (hobbyIds && !hobbyIds.length) throw new HttpError(400, "Pick at least one hobby.");
  const slots = Array.isArray(body.slots) ? cleanSlots(body.slots) : null;
  if (slots && !slots.length) throw new HttpError(400, "Pick at least one time slot when you're free.");

  await db.transaction(async (tx) => {
    await tx
      .update(appUser)
      .set({
        firstName: profile.firstName,
        lastName: profile.lastName,
        phone: profile.phone,
        streetAddress: profile.streetAddress,
        city: profile.city,
        state: profile.state,
        zipCode: profile.zipCode,
      })
      .where(eq(appUser.userId, userId));
    await tx
      .insert(userProfile)
      .values({ userId, bio: profile.bio })
      .onConflictDoUpdate({ target: userProfile.userId, set: { bio: profile.bio, updatedAt: sql`now()` } });
    if (hobbyIds) {
      await tx.delete(userHobby).where(eq(userHobby.userId, userId));
      await tx.insert(userHobby).values(hobbyIds.map((hobbyId) => ({ userId, hobbyId })));
    }
    if (slots) {
      await tx.delete(userAvailabilitySlot).where(eq(userAvailabilitySlot.userId, userId));
      await tx.insert(userAvailabilitySlot).values(slots.map((s) => ({ userId, ...s })));
    }
  });
}

// Replaces the saved availability records with the selected time slots.
async function setSlots(userId: string, body: Record<string, unknown>) {
  const slots = cleanSlots(body.slots);
  if (!slots.length) throw new HttpError(400, "Pick at least one time slot. Matches need a shared day and time.");
  await db.transaction(async (tx) => {
    await tx.delete(userAvailabilitySlot).where(eq(userAvailabilitySlot.userId, userId));
    await tx.insert(userAvailabilitySlot).values(slots.map((s) => ({ userId, ...s })));
  });
}

// Adds a hobby to the member’s saved hobbies without creating a duplicate.
async function addHobby(userId: string, hobbyId: string) {
  const [h] = await db.select({ id: hobby.hobbyId, name: hobby.hobbyName }).from(hobby).where(eq(hobby.hobbyId, hobbyId)).limit(1);
  if (!h) throw new HttpError(404, "That hobby doesn't exist.");
  await db.insert(userHobby).values({ userId, hobbyId }).onConflictDoNothing();
}

// Deletes a saved hobby while requiring the member to keep at least one.
async function removeHobby(userId: string, hobbyId: string) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(userHobby).where(eq(userHobby.userId, userId));
  const deleted = await db
    .delete(userHobby)
    .where(and(eq(userHobby.userId, userId), eq(userHobby.hobbyId, hobbyId), sql`${n} > 1`))
    .returning({ id: userHobby.hobbyId });
  if (!deleted.length) {
    throw new HttpError(n <= 1 ? 409 : 404, n <= 1 ? "Keep at least one hobby so we can match you." : "That hobby isn't saved.");
  }
}

// Removes the member’s application records and attempts to remove their stored photo.
async function deleteAccount(userId: string) {
  const [p] = await db.select({ key: userProfile.photoKey }).from(userProfile).where(eq(userProfile.userId, userId)).limit(1);
  await db.transaction(async (tx) => {
    // My chats go too (messages and participants cascade from the conversation).
    await tx.execute(sql`
      DELETE FROM conversation c
      WHERE c.conversation_id IN (SELECT conversation_id FROM conversation_participant WHERE user_id = ${userId})`);
    // Friend requests sent to me are removed; Hi Gems sent to me are kept (marked expired)
    // so they still count toward the sender's monthly limit.
    await tx.delete(friendRequest).where(and(eq(friendRequest.recipientId, userId), eq(friendRequest.requestType, "friend")));
    await tx
      .update(friendRequest)
      .set({ fRequestStatus: "expired" })
      .where(and(eq(friendRequest.recipientId, userId), eq(friendRequest.fRequestStatus, "pending")));
    // The customer record goes too. It is saved again if they log in later.
    await tx.delete(customerAccount).where(eq(customerAccount.userId, userId));
    // Everything else (profile, slots, hobbies, friendships, sent invites, notifications) cascades.
    await tx.delete(appUser).where(eq(appUser.userId, userId));
  });
  if (p?.key) await photos().delete(p.key).catch((err) => console.warn("Photo cleanup failed", err));
}

/* ---------- Photos (Netlify Blobs) ---------- */

// Lists supported image formats and checks the actual file contents.
const PHOTO_TYPES: Record<string, { ext: string; magic: (b: Uint8Array) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  "image/webp": {
    ext: "webp",
    magic: (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
  },
};
const EXT_TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const PHOTO_KEY_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

// Validates an uploaded image, saves it and updates the profile photo reference.
async function uploadPhoto(req: Request, userId: string) {
  assertSameOrigin(req);
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const kind = PHOTO_TYPES[type];
  if (!kind) throw new HttpError(415, "Upload a JPEG, PNG or WebP image.");
  if (Number(req.headers.get("content-length") ?? 0) > PHOTO_MAX_BYTES) throw new HttpError(413, "Photos must be under 2 MB.");
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.length || bytes.length > PHOTO_MAX_BYTES) throw new HttpError(413, "Photos must be under 2 MB.");
  if (!kind.magic(bytes)) throw new HttpError(415, "That file isn't a valid image.");

  const key = `${userId}/${crypto.randomUUID()}.${kind.ext}`;
  await photos().set(key, bytes.buffer as ArrayBuffer);
  const [old] = await db.select({ key: userProfile.photoKey }).from(userProfile).where(eq(userProfile.userId, userId)).limit(1);
  await db
    .insert(userProfile)
    .values({ userId, photoKey: key })
    .onConflictDoUpdate({ target: userProfile.userId, set: { photoKey: key, updatedAt: sql`now()` } });
  if (old?.key) await photos().delete(old.key).catch(() => null);
  return { photoUrl: photoUrl(key) };
}

// Clears the stored photo reference and attempts to delete the old image.
async function removePhoto(userId: string) {
  const [old] = await db.select({ key: userProfile.photoKey }).from(userProfile).where(eq(userProfile.userId, userId)).limit(1);
  await db.update(userProfile).set({ photoKey: null, updatedAt: sql`now()` }).where(eq(userProfile.userId, userId));
  if (old?.key) await photos().delete(old.key).catch(() => null);
}

// Retrieves a saved image using its storage key.
async function servePhoto(key: string) {
  if (!PHOTO_KEY_RE.test(key)) return new Response("Not found", { status: 404 });
  const data = await photos().get(key, { type: "arrayBuffer" });
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(data, {
    headers: {
      "Content-Type": EXT_TYPES[key.split(".").pop()!],
      // Each upload gets a new key, so a photo URL never changes content.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/* ---------- Relationships between me and other people ---------- */

interface Relationship {
  state: "none" | "friends" | "sent" | "received";
  type?: "friend" | "hi_gem";
  requestId?: string;
  conversationId?: string | null;
  canDeleteAt?: string;
  expiresAt?: string | null;
}

// Looks up relationships between the current member and other users.
async function relationships(me: string, others: string[]) {
  const map = new Map<string, Relationship & { hiGemSent: boolean }>();
  for (const id of others) map.set(id, { state: "none", hiGemSent: false });
  if (!others.length) return map;

  const [friends, invites] = await Promise.all([
    db
      .select()
      .from(friendship)
      .where(
        or(
          and(eq(friendship.userId, me), inArray(friendship.friendId, others)),
          and(eq(friendship.friendId, me), inArray(friendship.userId, others)),
        ),
      ),
    db
      .select()
      .from(friendRequest)
      .where(
        or(
          and(eq(friendRequest.senderId, me), inArray(friendRequest.recipientId, others)),
          and(eq(friendRequest.recipientId, me), inArray(friendRequest.senderId, others)),
        ),
      ),
  ]);

  for (const r of invites) {
    const other = r.senderId === me ? r.recipientId! : r.senderId;
    const rel = map.get(other)!;
    if (r.senderId === me && r.requestType === "hi_gem") rel.hiGemSent = true;
    if (r.fRequestStatus === "pending") {
      Object.assign(rel, {
        state: r.senderId === me ? "sent" : "received",
        type: r.requestType,
        requestId: r.fRequestId,
        expiresAt: r.expiresAt?.toISOString() ?? null,
        canDeleteAt: new Date(r.createdAt.getTime() + REQUEST_DELETE_AFTER_DAYS * DAY_MS).toISOString(),
      });
    }
  }
  for (const f of friends) {
    const other = f.userId === me ? f.friendId : f.userId;
    Object.assign(map.get(other)!, { state: "friends", conversationId: f.conversationId });
  }
  return map;
}

/* ---------- Search: find matches in the database ---------- */
// A match shares at least one hobby, lives in the same area (same first 3 ZIP digits,
// or the exact ZIP) and is free in at least one of the same day + time slots.

// Searches the database for people using location, hobby and availability filters.
async function searchMatches(v: Viewer, url: URL) {
  if (!v.demo) await requireComplete(v.userId);
  await expireHiGems();
  const me = v.userId;
  const q = url.searchParams;

  const [mine] = await db.select({ zip: appUser.zipCode }).from(appUser).where(eq(appUser.userId, me)).limit(1);
  const zip = (q.get("zip") ? cleanZip(q.get("zip")) : (mine?.zip ?? "")).slice(0, 5);
  if (!zip) throw new HttpError(400, "Enter a ZIP code to search.");
  const area = q.get("area") === "exact" ? "exact" : "nearby";
  const hobbyId = q.get("hobby") ? cleanUuid(q.get("hobby"), "hobby") : null;
  const day = q.get("day") || null;
  const slot = q.get("slot") || null;
  if (day && !isDay(day)) throw new HttpError(400, "Pick a day of the week.");
  if (slot && !isSlot(slot)) throw new HttpError(400, "Pick morning, afternoon or night.");

  // Each filter is a piece of SQL; values are bound as parameters.
  const zipCond = area === "exact" ? sql`left(u.zip_code, 5) = ${zip}` : sql`left(u.zip_code, 3) = left(${zip}, 3)`;
  const hobbyCond = hobbyId
    ? sql`uh.hobby_id = ${hobbyId}`
    : sql`uh.hobby_id IN (SELECT mh.hobby_id FROM user_hobby mh WHERE mh.user_id = ${me})`;
  const dayCond = day
    ? sql`s.day_of_week = ${day}`
    : sql`EXISTS (SELECT 1 FROM user_availability_slot ms
                  WHERE ms.user_id = ${me} AND ms.day_of_week = s.day_of_week AND ms.time_slot = s.time_slot)`;
  const slotCond = slot ? sql`s.time_slot = ${slot}` : sql`TRUE`;
  const demoCond = v.demo ? sql`u.source = 'sample'` : sql`TRUE`;

  // Runs a SQL query joining user, profile, hobby and availability records.
  const found = await rows<{
    id: string;
    username: string;
    first: string;
    last_initial: string;
    same_zip: boolean;
    bio: string | null;
    photo_key: string | null;
    shared_hobbies: string[];
    shared_slots: string[];
  }>(
    db,
    sql`
    SELECT u.user_id AS id, u.username, u.first_name AS first, left(u.last_name, 1) AS last_initial,
           (left(u.zip_code, 5) = ${zip}) AS same_zip, p.bio, p.photo_key,
           array_agg(DISTINCT uh.hobby_id::text) AS shared_hobbies,
           array_agg(DISTINCT s.day_of_week || ':' || s.time_slot) AS shared_slots
    FROM app_user u
    JOIN user_profile p            ON p.user_id = u.user_id
    JOIN user_hobby uh             ON uh.user_id = u.user_id
    JOIN user_availability_slot s  ON s.user_id = u.user_id
    WHERE u.user_id <> ${me}
      AND u.street_address IS NOT NULL
      AND ${zipCond}
      AND ${hobbyCond}
      AND ${dayCond}
      AND ${slotCond}
      AND ${demoCond}
      AND NOT EXISTS (
        SELECT 1 FROM user_block b
        WHERE (b.blocker_id = ${me} AND b.blocked_id = u.user_id)
           OR (b.blocker_id = u.user_id AND b.blocked_id = ${me}))
    GROUP BY u.user_id, p.user_id
    ORDER BY count(DISTINCT uh.hobby_id) DESC,
             count(DISTINCT s.day_of_week || ':' || s.time_slot) DESC,
             u.first_name
    LIMIT 50`,
  );

  const ids = found.map((r) => r.id);
  const [allHobbies, rels] = await Promise.all([
    ids.length
      ? db.select({ userId: userHobby.userId, hobbyId: userHobby.hobbyId }).from(userHobby).where(inArray(userHobby.userId, ids)).orderBy(userHobby.addedAt)
      : Promise.resolve([]),
    relationships(me, ids),
  ]);

  return {
    query: { hobby: hobbyId, zip, area, day, slot },
    matches: found.map((r) => ({
      id: r.id,
      username: r.username,
      first: r.first,
      last: `${r.last_initial}.`,
      bio: r.bio ?? "",
      photoUrl: photoUrl(r.photo_key),
      sameZip: r.same_zip,
      sharedHobbies: r.shared_hobbies,
      sharedSlots: r.shared_slots,
      hobbies: allHobbies.filter((h) => h.userId === r.id).map((h) => h.hobbyId),
      relationship: rels.get(r.id),
    })),
  };
}

/* ---------- Invites ---------- */

// Retrieves received and sent friend requests and Hi Gems.
async function invites(v: Viewer) {
  await expireHiGems();
  const me = v.userId;
  const demoCond = v.demo ? sql`AND o.source = 'sample'` : sql``;
  const [incoming, outgoing, allowance] = await Promise.all([
    rows<Record<string, any>>(
      db,
      sql`
      SELECT r.f_request_id AS id, r.request_type AS type, r.message, r.created_at, r.expires_at,
             o.user_id AS person_id, o.username, o.first_name AS first, left(o.last_name, 1) AS last_initial, p.photo_key
      FROM friend_request r
      JOIN app_user o ON o.user_id = r.sender_id
      LEFT JOIN user_profile p ON p.user_id = o.user_id
      WHERE r.recipient_id = ${me} AND r.f_request_status = 'pending' ${demoCond}
      ORDER BY r.created_at DESC`,
    ),
    rows<Record<string, any>>(
      db,
      sql`
      SELECT r.f_request_id AS id, r.request_type AS type, r.f_request_status AS status, r.message,
             r.created_at, r.expires_at, r.responded_at,
             o.user_id AS person_id, o.username, o.first_name AS first, left(o.last_name, 1) AS last_initial, p.photo_key
      FROM friend_request r
      LEFT JOIN app_user o ON o.user_id = r.recipient_id
      LEFT JOIN user_profile p ON p.user_id = o.user_id
      WHERE r.sender_id = ${me}
      ORDER BY r.created_at DESC
      LIMIT 50`,
    ),
    hiGemAllowance(db, me),
  ]);

  const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);
  const person = (r: Record<string, any>) =>
    r.person_id
      ? { id: r.person_id, username: r.username, first: r.first, last: `${r.last_initial}.`, photoUrl: photoUrl(r.photo_key) }
      : null;

  return {
    hiGems: allowance,
    incoming: incoming.map((r) => ({
      id: r.id,
      type: r.type,
      message: r.message ?? "",
      createdAt: iso(r.created_at),
      expiresAt: iso(r.expires_at),
      person: person(r),
    })),
    outgoing: outgoing.map((r) => ({
      id: r.id,
      type: r.type,
      status: r.status,
      message: r.message ?? "",
      createdAt: iso(r.created_at),
      expiresAt: iso(r.expires_at),
      respondedAt: iso(r.responded_at),
      canDeleteAt:
        r.type === "friend" ? new Date(new Date(r.created_at).getTime() + REQUEST_DELETE_AFTER_DAYS * DAY_MS).toISOString() : null,
      person: person(r),
    })),
  };
}

// Checks shared by friend requests and Hi Gems.
// Checks whether a member is allowed to send an invitation to another person.
async function assertCanInvite(exec: Exec, me: string, recipientId: string) {
  if (recipientId === me) throw new HttpError(400, "Pick someone else to connect with.");
  const [recipient] = await exec.select({ id: appUser.userId, first: appUser.firstName }).from(appUser).where(eq(appUser.userId, recipientId)).limit(1);
  if (!recipient) throw new HttpError(404, "That person isn't on DAZWMe any more.");
  if (await isBlocked(exec, me, recipientId)) throw new HttpError(403, "You can't connect with this person.");
  if (await areFriends(exec, me, recipientId)) throw new HttpError(409, `You and ${recipient.first} are already friends.`);
  const [open] = await exec
    .select({ id: friendRequest.fRequestId, sender: friendRequest.senderId })
    .from(friendRequest)
    .where(
      and(
        eq(friendRequest.fRequestStatus, "pending"),
        or(
          and(eq(friendRequest.senderId, me), eq(friendRequest.recipientId, recipientId)),
          and(eq(friendRequest.senderId, recipientId), eq(friendRequest.recipientId, me)),
        ),
      ),
    )
    .limit(1);
  if (open) {
    throw new HttpError(
      409,
      open.sender === me
        ? `You already have an invite waiting with ${recipient.first}.`
        : `${recipient.first} already invited you. Check your Requests.`,
    );
  }
  return recipient;
}

// Retrieves the sender’s name for notifications.
async function senderName(exec: Exec, userId: string) {
  const [u] = await exec.select({ first: appUser.firstName }).from(appUser).where(eq(appUser.userId, userId)).limit(1);
  return u?.first ?? "Someone";
}

// Adds a new friend request after checking the invitation rules.
async function sendFriendRequest(me: string, body: Record<string, unknown>) {
  await requireComplete(me);
  await expireHiGems();
  const recipientId = cleanUuid(body.recipientId, "person");
  return db.transaction(async (tx) => {
    const recipient = await assertCanInvite(tx, me, recipientId);
    const [created] = await tx
      .insert(friendRequest)
      .values({ senderId: me, recipientId, requestType: "friend", fRequestStatus: "pending" })
      .returning({ id: friendRequest.fRequestId, createdAt: friendRequest.createdAt });
    await tx.insert(notification).values({
      userId: recipientId,
      notificationType: "friend_request",
      notificationMessage: `${await senderName(tx, me)} sent you a friend request.`,
    });
    return { id: created.id, to: recipient.first, canDeleteAt: new Date(created.createdAt.getTime() + REQUEST_DELETE_AFTER_DAYS * DAY_MS).toISOString() };
  });
}

// Checks the monthly limit and saves a Hi Gem greeting.
async function sendHiGem(me: string, body: Record<string, unknown>) {
  await requireComplete(me);
  await expireHiGems();
  const recipientId = cleanUuid(body.recipientId, "person");
  const greeting =
    typeof body.message === "string" && body.message.trim() ? cleanMessage(body.message, "Your Hi Gem", 200) : "Hi! 💎 Want to hang out?";

  return db.transaction(async (tx) => {
    // Lock my row so two Hi Gems sent at the same moment can't both slip under the limit.
    await tx.select({ id: appUser.userId }).from(appUser).where(eq(appUser.userId, me)).for("update");
    const recipient = await assertCanInvite(tx, me, recipientId);

    const [before] = await tx
      .select({ id: friendRequest.fRequestId })
      .from(friendRequest)
      .where(and(eq(friendRequest.senderId, me), eq(friendRequest.recipientId, recipientId), eq(friendRequest.requestType, "hi_gem")))
      .limit(1);
    if (before) throw new HttpError(409, `You've already sent ${recipient.first} a Hi Gem. Try a friend request instead.`);

    const allowance = await hiGemAllowance(tx, me);
    if (allowance.remaining <= 0) {
      const resets = new Date(allowance.resetsAt).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
      throw new HttpError(429, `You've used all ${HI_GEM_LIMIT} Hi Gems this month. You get 3 new ones on ${resets}.`);
    }

    const [created] = await tx
      .insert(friendRequest)
      .values({
        senderId: me,
        recipientId,
        requestType: "hi_gem",
        fRequestStatus: "pending",
        message: greeting,
        expiresAt: sql`now() + make_interval(days => ${HI_GEM_TTL_DAYS})`,
      })
      .returning({ id: friendRequest.fRequestId, expiresAt: friendRequest.expiresAt });
    await tx.insert(notification).values({
      userId: recipientId,
      notificationType: "hi_gem",
      notificationMessage: `${await senderName(tx, me)} sent you a Hi Gem 💎. Reply within ${HI_GEM_TTL_DAYS} days to become friends.`,
    });
    return { id: created.id, to: recipient.first, expiresAt: created.expiresAt, hiGems: await hiGemAllowance(tx, me) };
  });
}

// Creates the friendship, its direct conversation and both participants, all in one transaction.
// Creates or reuses a conversation and connects the two members as friends.
async function makeFriends(tx: Tx, a: string, b: string, requestId: string, context: string) {
  const existing = await areFriends(tx, a, b);
  if (existing?.c) return existing.c;
  const [conv] = await tx.insert(conversation).values({ conversationType: "direct" }).returning({ id: conversation.conversationId });
  await tx.insert(conversationParticipant).values([
    { conversationId: conv.id, userId: a },
    { conversationId: conv.id, userId: b },
  ]);
  await tx.insert(directConversation).values({ conversationId: conv.id, matchingContext: context });
  const [lo, hi] = pair(a, b);
  if (existing) {
    await tx.update(friendship).set({ conversationId: conv.id }).where(and(eq(friendship.userId, lo), eq(friendship.friendId, hi)));
  } else {
    await tx.insert(friendship).values({ userId: lo, friendId: hi, fRequestId: requestId, conversationId: conv.id });
  }
  return conv.id;
}

// Finds a hobby that both members have saved.
async function sharedHobbyContext(exec: Exec, a: string, b: string, fallback: string) {
  const [h] = await rows<{ name: string }>(
    exec,
    sql`SELECT h.hobby_name AS name FROM user_hobby x JOIN user_hobby y ON y.hobby_id = x.hobby_id AND y.user_id = ${b}
        JOIN hobby h ON h.hobby_id = x.hobby_id WHERE x.user_id = ${a} ORDER BY h.hobby_name LIMIT 1`,
  );
  return h ? `${fallback} · ${h.name}` : fallback;
}

// Updates a pending friend request and creates a friendship when accepted.
async function respondToFriendRequest(me: string, id: string, accept: boolean) {
  return db.transaction(async (tx) => {
    const [r] = await tx
      .update(friendRequest)
      .set({ fRequestStatus: accept ? "accepted" : "declined", respondedAt: sql`now()` })
      .where(
        and(
          eq(friendRequest.fRequestId, id),
          eq(friendRequest.recipientId, me),
          eq(friendRequest.requestType, "friend"),
          eq(friendRequest.fRequestStatus, "pending"),
        ),
      )
      .returning({ senderId: friendRequest.senderId });
    if (!r) throw new HttpError(404, "That friend request isn't waiting for you any more.");
    if (!accept) return { status: "declined" };

    if (await isBlocked(tx, me, r.senderId)) throw new HttpError(403, "You can't connect with this person.");
    const conversationId = await makeFriends(tx, me, r.senderId, id, await sharedHobbyContext(tx, me, r.senderId, "Friend request"));
    await tx.insert(notification).values({
      userId: r.senderId,
      notificationType: "friend_accepted",
      notificationMessage: `${await senderName(tx, me)} accepted your friend request. You can message each other now.`,
    });
    return { status: "accepted", conversationId };
  });
}

// Deletes a pending friend request only when the sender and waiting period meet the rules.
async function deleteFriendRequest(me: string, id: string) {
  const [r] = await db.select().from(friendRequest).where(and(eq(friendRequest.fRequestId, id), eq(friendRequest.senderId, me))).limit(1);
  if (!r) throw new HttpError(404, "That request doesn't exist.");
  if (r.requestType === "hi_gem") throw new HttpError(403, "A Hi Gem can't be taken back once it's sent.");
  if (r.fRequestStatus !== "pending") throw new HttpError(409, "Only requests that are still waiting for an answer can be deleted.");

  const deleted = await db
    .delete(friendRequest)
    .where(
      and(
        eq(friendRequest.fRequestId, id),
        eq(friendRequest.senderId, me),
        eq(friendRequest.fRequestStatus, "pending"),
        sql`${friendRequest.createdAt} <= now() - make_interval(days => ${REQUEST_DELETE_AFTER_DAYS})`,
      ),
    )
    .returning({ id: friendRequest.fRequestId });
  if (!deleted.length) {
    const when = new Date(r.createdAt.getTime() + REQUEST_DELETE_AFTER_DAYS * DAY_MS);
    throw new HttpError(
      403,
      `You can delete this request ${REQUEST_DELETE_AFTER_DAYS} days after sending it, on ${when.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" })} UTC.`,
    );
  }
  return { deleted: id };
}

// Accepts a valid Hi Gem reply and opens a conversation between the two members.
async function replyToHiGem(me: string, id: string, body: Record<string, unknown>) {
  const text = cleanMessage(body.message, "Your reply", 1000);
  return db.transaction(async (tx) => {
    const [r] = await tx
      .update(friendRequest)
      .set({ fRequestStatus: "accepted", respondedAt: sql`now()` })
      .where(
        and(
          eq(friendRequest.fRequestId, id),
          eq(friendRequest.recipientId, me),
          eq(friendRequest.requestType, "hi_gem"),
          eq(friendRequest.fRequestStatus, "pending"),
          sql`${friendRequest.expiresAt} > now()`,
        ),
      )
      .returning({ senderId: friendRequest.senderId, greeting: friendRequest.message, sentAt: friendRequest.createdAt });
    if (!r) {
      const [gone] = await tx
        .select({ expiresAt: friendRequest.expiresAt })
        .from(friendRequest)
        .where(and(eq(friendRequest.fRequestId, id), eq(friendRequest.recipientId, me)))
        .limit(1);
      if (gone?.expiresAt && gone.expiresAt.getTime() <= Date.now()) throw new HttpError(410, "This Hi Gem expired, so it can't be answered.");
      throw new HttpError(404, "That Hi Gem isn't waiting for you any more.");
    }
    if (await isBlocked(tx, me, r.senderId)) throw new HttpError(403, "You can't connect with this person.");

    // Replying makes you friends and starts the chat with the Hi Gem and your reply.
    const conversationId = await makeFriends(tx, me, r.senderId, id, await sharedHobbyContext(tx, me, r.senderId, "Hi Gem 💎"));
    await tx.insert(message).values([
      { conversationId, senderId: r.senderId, messageText: r.greeting || "Hi! 💎", sentAt: r.sentAt },
      { conversationId, senderId: me, messageText: text },
    ]);
    await tx.insert(notification).values({
      userId: r.senderId,
      notificationType: "hi_gem_reply",
      notificationMessage: `${await senderName(tx, me)} replied to your Hi Gem. You're friends now!`,
    });
    return { status: "accepted", conversationId };
  });
}

/* ---------- Messages (friends only) ---------- */

// Retrieves the member’s conversations.
async function conversations(me: string) {
  const list = await rows<Record<string, any>>(
    db,
    sql`
    SELECT c.conversation_id AS id, c.created_at, dc.matching_context AS context, f.created_at AS friends_since,
           o.user_id AS person_id, o.username, o.first_name AS first, left(o.last_name, 1) AS last_initial, op.photo_key,
           lm.message_text AS last_text, lm.sent_at AS last_at, lm.sender_id AS last_from
    FROM conversation_participant mine
    JOIN conversation c               ON c.conversation_id = mine.conversation_id AND c.conversation_type = 'direct'
    JOIN conversation_participant oth ON oth.conversation_id = c.conversation_id AND oth.user_id <> mine.user_id
    JOIN app_user o                   ON o.user_id = oth.user_id
    LEFT JOIN user_profile op         ON op.user_id = o.user_id
    JOIN friendship f                 ON f.user_id = least(mine.user_id, o.user_id) AND f.friend_id = greatest(mine.user_id, o.user_id)
    LEFT JOIN direct_conversation dc  ON dc.conversation_id = c.conversation_id
    LEFT JOIN LATERAL (
      SELECT m.message_text, m.sent_at, m.sender_id FROM message m
      WHERE m.conversation_id = c.conversation_id ORDER BY m.sent_at DESC LIMIT 1
    ) lm ON TRUE
    WHERE mine.user_id = ${me}
    ORDER BY coalesce(lm.sent_at, c.created_at) DESC`,
  );
  const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);
  return {
    conversations: list.map((r) => ({
      id: r.id,
      context: r.context ?? "",
      friendsSince: iso(r.friends_since),
      person: { id: r.person_id, username: r.username, first: r.first, last: `${r.last_initial}.`, photoUrl: photoUrl(r.photo_key) },
      last: r.last_text ? { text: r.last_text, at: iso(r.last_at), from: r.last_from } : null,
    })),
  };
}

// Only the two friends in a conversation may read or write it.
// Checks that the member belongs to an allowed conversation between friends.
async function assertCanChat(me: string, conversationId: string) {
  const [ok] = await rows<{ other: string }>(
    db,
    sql`
    SELECT oth.user_id AS other
    FROM conversation_participant mine
    JOIN conversation_participant oth ON oth.conversation_id = mine.conversation_id AND oth.user_id <> mine.user_id
    JOIN friendship f ON f.user_id = least(mine.user_id, oth.user_id) AND f.friend_id = greatest(mine.user_id, oth.user_id)
    WHERE mine.conversation_id = ${conversationId} AND mine.user_id = ${me}
      AND NOT EXISTS (
        SELECT 1 FROM user_block b
        WHERE (b.blocker_id = mine.user_id AND b.blocked_id = oth.user_id)
           OR (b.blocker_id = oth.user_id AND b.blocked_id = mine.user_id))
    LIMIT 1`,
  );
  if (!ok) throw new HttpError(403, "You can only message your friends.");
}

// Retrieves messages for an authorized conversation, optionally after a given time.
async function listMessages(me: string, conversationId: string, after: string | null) {
  await assertCanChat(me, conversationId);
  const afterDate = after && !Number.isNaN(Date.parse(after)) ? new Date(after) : null;
  const list = await db
    .select({ id: message.messageId, from: message.senderId, text: message.messageText, at: message.sentAt })
    .from(message)
    .where(and(eq(message.conversationId, conversationId), afterDate ? sql`${message.sentAt} > ${afterDate.toISOString()}` : undefined))
    .orderBy(desc(message.sentAt))
    .limit(200);
  return { messages: list.reverse() };
}

// Validates a chat message and inserts it into the message table.
async function sendMessage(me: string, conversationId: string, body: Record<string, unknown>) {
  await assertCanChat(me, conversationId);
  const text = cleanMessage(body.text, "Your message", 1000);
  const [m] = await db
    .insert(message)
    .values({ conversationId, senderId: me, messageText: text })
    .returning({ id: message.messageId, from: message.senderId, text: message.messageText, at: message.sentAt });
  return m;
}

/* ---------- Notifications ---------- */

// Retrieves the member’s latest visible notifications.
async function notifications(me: string) {
  const list = await db
    .select({
      id: notification.notificationId,
      type: notification.notificationType,
      text: notification.notificationMessage,
      read: sql<boolean>`${notification.readStatus} = 'read'`,
      at: notification.createdAt,
    })
    .from(notification)
    .where(and(eq(notification.userId, me), eq(notification.silentNotification, false)))
    .orderBy(desc(notification.createdAt))
    .limit(30);
  return { notifications: list };
}

// Updates unread notifications to read.
async function markNotificationsRead(me: string) {
  await db
    .update(notification)
    .set({ readStatus: "read" })
    .where(and(eq(notification.userId, me), eq(notification.readStatus, "unread")));
}

/* ---------- Router ---------- */

type Handler = (req: Request, params: string[], url: URL) => Promise<Response>;
const ID = "([0-9a-fA-F-]{36})";

// Connects each HTTP method and API address to the function that handles it.
const routes: [string, RegExp, Handler][] = [
  ["GET", /^\/api\/catalog$/, async () => json(await catalog())],

  [
    "POST",
    /^\/api\/session$/,
    async (req) => {
      assertSameOrigin(req);
      const identity = await requireIdentity(req);
      await recordCustomer(identity, { login: true });
      return json({ customer: await customerRecord(identity.id) });
    },
  ],
  ["GET", /^\/api\/me$/, async (req) => json(await getMe(req))],
  [
    "POST",
    /^\/api\/me$/,
    async (req) => {
      assertSameOriginJson(req);
      const identity = await requireIdentity(req);
      await joinProfile(identity, await readJson(req));
      return json({ ...(await meById((await memberId(identity))!)), demo: false }, 201);
    },
  ],
  [
    "PUT",
    /^\/api\/me$/,
    async (req) => {
      assertSameOriginJson(req);
      const me = await member(req);
      await updateProfile(me, await readJson(req));
      return json({ ...(await meById(me)), demo: false });
    },
  ],
  [
    "DELETE",
    /^\/api\/me$/,
    async (req) => {
      assertSameOriginJson(req);
      const me = await member(req);
      const body = await readJson(req);
      if (body.confirm !== "DELETE") throw new HttpError(400, "Type DELETE to confirm.");
      await deleteAccount(me);
      return json({ deleted: true });
    },
  ],
  [
    "PUT",
    /^\/api\/me\/availability$/,
    async (req) => {
      assertSameOriginJson(req);
      const me = await member(req);
      await setSlots(me, await readJson(req));
      return json({ ...(await meById(me)), demo: false });
    },
  ],
  [
    "POST",
    new RegExp(`^/api/me/hobbies/${ID}$`),
    async (req, [id]) => {
      assertSameOrigin(req);
      const me = await member(req);
      await addHobby(me, cleanUuid(id, "hobby"));
      return json({ ...(await meById(me)), demo: false }, 201);
    },
  ],
  [
    "DELETE",
    new RegExp(`^/api/me/hobbies/${ID}$`),
    async (req, [id]) => {
      assertSameOrigin(req);
      const me = await member(req);
      await removeHobby(me, cleanUuid(id, "hobby"));
      return json({ ...(await meById(me)), demo: false });
    },
  ],
  ["POST", /^\/api\/me\/photo$/, async (req) => json(await uploadPhoto(req, await member(req)), 201)],
  [
    "DELETE",
    /^\/api\/me\/photo$/,
    async (req) => {
      assertSameOrigin(req);
      await removePhoto(await member(req));
      return json({ photoUrl: null });
    },
  ],
  ["GET", /^\/api\/photos\/(.+)$/, async (_req, [key]) => servePhoto(key)],

  ["GET", /^\/api\/matches$/, async (req, _p, url) => json(await searchMatches(await viewer(req, { allowDemo: true }), url))],

  ["GET", /^\/api\/invites$/, async (req) => json(await invites(await viewer(req, { allowDemo: true })))],
  [
    "POST",
    /^\/api\/friend-requests$/,
    async (req) => {
      assertSameOriginJson(req);
      const me = await member(req);
      return json(await sendFriendRequest(me, await readJson(req)), 201);
    },
  ],
  [
    "POST",
    new RegExp(`^/api/friend-requests/${ID}/(accept|decline)$`),
    async (req, [id, action]) => {
      assertSameOrigin(req);
      const me = await member(req);
      return json(await respondToFriendRequest(me, cleanUuid(id), action === "accept"));
    },
  ],
  [
    "DELETE",
    new RegExp(`^/api/friend-requests/${ID}$`),
    async (req, [id]) => {
      assertSameOrigin(req);
      const me = await member(req);
      return json(await deleteFriendRequest(me, cleanUuid(id)));
    },
  ],
  [
    "POST",
    /^\/api\/hi-gems$/,
    async (req) => {
      assertSameOriginJson(req);
      const me = await member(req);
      return json(await sendHiGem(me, await readJson(req)), 201);
    },
  ],
  [
    "POST",
    new RegExp(`^/api/hi-gems/${ID}/reply$`),
    async (req, [id]) => {
      assertSameOriginJson(req);
      const me = await member(req);
      return json(await replyToHiGem(me, cleanUuid(id), await readJson(req)), 201);
    },
  ],

  ["GET", /^\/api\/conversations$/, async (req) => json(await conversations((await viewer(req, { allowDemo: true })).userId))],
  [
    "GET",
    new RegExp(`^/api/conversations/${ID}/messages$`),
    async (req, [id], url) =>
      json(await listMessages((await viewer(req, { allowDemo: true })).userId, cleanUuid(id, "conversation"), url.searchParams.get("after"))),
  ],
  [
    "POST",
    new RegExp(`^/api/conversations/${ID}/messages$`),
    async (req, [id]) => {
      assertSameOriginJson(req);
      const me = await member(req);
      return json(await sendMessage(me, cleanUuid(id, "conversation"), await readJson(req)), 201);
    },
  ],

  ["GET", /^\/api\/notifications$/, async (req) => json(await notifications((await viewer(req, { allowDemo: true })).userId))],
  [
    "POST",
    /^\/api\/notifications\/read$/,
    async (req) => {
      assertSameOrigin(req);
      await markNotificationsRead(await member(req));
      return json({ ok: true });
    },
  ],
];

// Matches the incoming request to a route and returns its result or an error.
export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "");

  try {
    let pathMatched = false;
    for (const [method, pattern, handle] of routes) {
      const m = path.match(pattern);
      if (!m) continue;
      pathMatched = true;
      if (method === req.method) return await handle(req, m.slice(1), url);
    }
    return json({ error: pathMatched ? "Method not allowed" : "Not found" }, pathMatched ? 405 : 404);
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    const e = err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
    const code = e?.code ?? e?.cause?.code;
    const constraint = e?.constraint ?? e?.cause?.constraint ?? "";
    if (code === "23505") {
      // Unique-constraint races, e.g. two people inviting each other at the same moment.
      if (constraint.includes("friend_request")) return json({ error: "There's already an open invite between you two." }, 409);
      if (constraint.includes("friendship")) return json({ error: "You're already friends." }, 409);
      return json({ error: "That username or email is already taken." }, 409);
    }
    console.error(err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}

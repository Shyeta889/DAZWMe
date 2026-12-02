// DAZWMe API (Netlify Server).
// Serves the test dataset stored in Netlify Database and lets people who
// log in with Netlify Identity add themselves to it.
//
//   GET  /api/catalog            hobby categories + hobbies (public)
//   GET  /api/people             everyone in the test data, public fields only (public)
//   GET  /api/me                 the logged-in person's record (or joined: false)
//   POST /api/me                 join the test data (creates user, profile, availability, hobbies)
//   PUT  /api/me/availability    replace free days
//   PUT  /api/me/hobbies         replace saved hobbies
//   POST /api/friend-requests    send a friend request
import type { Config } from "@netlify/server";
import { and, eq, inArray, or } from "drizzle-orm";
import {
  appUser,
  db,
  friendRequest,
  hobby,
  hobbyCategory,
  userAvailability,
  userBlock,
  userHobby,
  userProfile,
} from "../../db/index.ts";

export const config: Config = { path: "/api/*" };

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
type Day = (typeof DAYS)[number];
type Availability = Record<Day, boolean>;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

/* ---------- Auth: verify the Netlify Identity token ---------- */

interface IdentityUser {
  id: string;
  email: string;
  name: string;
}

// Short-lived cache so each request doesn't re-verify the same token.
const tokenCache = new Map<string, { user: IdentityUser; until: number }>();

function readToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)nf_jwt=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function currentIdentity(req: Request): Promise<IdentityUser | null> {
  const token = readToken(req);
  if (!token) return null;

  const cached = tokenCache.get(token);
  if (cached && cached.until > Date.now()) return cached.user;

  // Ask this site's Identity service who the token belongs to. It rejects
  // expired or forged tokens, so no signing secret is needed here.
  const res = await fetch(new URL("/.netlify/identity/user", req.url), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.id || !data?.email) return null;

  const user: IdentityUser = {
    id: data.id,
    email: String(data.email).toLowerCase(),
    name: data.user_metadata?.full_name ?? "",
  };
  if (tokenCache.size > 500) tokenCache.clear();
  tokenCache.set(token, { user, until: Date.now() + 60_000 });
  return user;
}

async function requireIdentity(req: Request): Promise<IdentityUser> {
  const identity = await currentIdentity(req);
  if (!identity) throw new HttpError(401, "Please log in first.");
  return identity;
}

// Writes are authenticated by cookie, so only accept same-origin JSON requests.
function assertSameOriginJson(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) throw new HttpError(403, "Cross-site request refused.");
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    throw new HttpError(415, "Send JSON.");
  }
}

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

function cleanText(value: unknown, field: string, { min = 0, max = 100, required = false } = {}): string {
  const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (required && !text) throw new HttpError(400, `${field} is required.`);
  if (text && text.length < min) throw new HttpError(400, `${field} must be at least ${min} characters.`);
  if (text.length > max) throw new HttpError(400, `${field} must be ${max} characters or fewer.`);
  return text;
}

function cleanAvailability(value: unknown): Availability {
  const src = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(DAYS.map((d) => [d, src[d] === true])) as Availability;
}

async function cleanHobbyIds(value: unknown): Promise<string[]> {
  if (!Array.isArray(value)) return [];
  const ids = [...new Set(value.filter((v): v is string => typeof v === "string" && UUID_RE.test(v)))].slice(0, 50);
  if (!ids.length) return [];
  const found = await db.select({ id: hobby.hobbyId }).from(hobby).where(inArray(hobby.hobbyId, ids));
  return found.map((h) => h.id);
}

/* ---------- Queries ---------- */

async function catalog() {
  const [categories, hobbies] = await Promise.all([
    db.select().from(hobbyCategory).orderBy(hobbyCategory.hobbyCatName),
    db.select().from(hobby).orderBy(hobby.createdAt, hobby.hobbyName),
  ]);
  return {
    categories: categories.map((c) => ({ id: c.hobbyCatId, name: c.hobbyCatName, desc: c.hobbyCatDesc ?? "" })),
    hobbies: hobbies.map((h) => ({ id: h.hobbyId, cat: h.hobbyCatId, name: h.hobbyName, desc: h.hobbyDesc ?? "" })),
  };
}

// Public view of everyone in the test data. Contact details are never sent.
async function people() {
  const [users, profiles, availability, saved, requests, blocks] = await Promise.all([
    db
      .select({
        id: appUser.userId,
        username: appUser.username,
        first: appUser.firstName,
        last: appUser.lastName,
        source: appUser.source,
        createdAt: appUser.createdAt,
      })
      .from(appUser)
      .orderBy(appUser.createdAt, appUser.username),
    db.select().from(userProfile),
    db.select().from(userAvailability),
    db.select({ userId: userHobby.userId, hobbyId: userHobby.hobbyId }).from(userHobby).orderBy(userHobby.addedAt),
    db.select().from(friendRequest),
    db.select().from(userBlock),
  ]);

  const profileBy = new Map(profiles.map((p) => [p.userId, p]));
  const availBy = new Map(availability.map((a) => [a.userId, a]));

  return {
    users: users.map((u) => {
      const p = profileBy.get(u.id);
      const a = availBy.get(u.id);
      return {
        id: u.id,
        username: u.username,
        first: u.first,
        // Respect the profile's last-name visibility; fall back to an initial.
        last: p?.lastNameVisible ? u.last : `${u.last.charAt(0)}.`,
        bio: p?.bio ?? "",
        source: u.source,
        joinedAt: u.createdAt,
        hobbies: saved.filter((s) => s.userId === u.id).map((s) => s.hobbyId),
        availability: Object.fromEntries(DAYS.map((d) => [d, Boolean(a?.[d])])),
      };
    }),
    friendRequests: requests.map((r) => ({ id: r.fRequestId, from: r.senderId, to: r.recipientId, status: r.fRequestStatus })),
    blocks: blocks.map((b) => ({ blocker: b.blockerId, blocked: b.blockedId })),
  };
}

async function meRecord(identity: IdentityUser) {
  const [u] = await db.select().from(appUser).where(eq(appUser.identityId, identity.id)).limit(1);
  if (!u) return { joined: false, email: identity.email, name: identity.name };

  const [[p], [a], saved] = await Promise.all([
    db.select().from(userProfile).where(eq(userProfile.userId, u.userId)).limit(1),
    db.select().from(userAvailability).where(eq(userAvailability.userId, u.userId)).limit(1),
    db.select({ hobbyId: userHobby.hobbyId }).from(userHobby).where(eq(userHobby.userId, u.userId)).orderBy(userHobby.addedAt),
  ]);
  return {
    joined: true,
    email: u.email,
    user: {
      id: u.userId,
      username: u.username,
      first: u.firstName,
      last: u.lastName,
      zip: u.zipCode ?? "",
      bio: p?.bio ?? "",
      source: u.source,
      joinedAt: u.createdAt,
      hobbies: saved.map((s) => s.hobbyId),
      availability: Object.fromEntries(DAYS.map((d) => [d, Boolean(a?.[d])])),
    },
  };
}

async function requireMember(identity: IdentityUser) {
  const [u] = await db.select({ id: appUser.userId }).from(appUser).where(eq(appUser.identityId, identity.id)).limit(1);
  if (!u) throw new HttpError(409, "Join the test data first.");
  return u.id;
}

/* ---------- Mutations ---------- */

async function joinTestData(identity: IdentityUser, body: Record<string, unknown>) {
  const [existing] = await db.select({ id: appUser.userId }).from(appUser).where(eq(appUser.identityId, identity.id)).limit(1);
  if (existing) throw new HttpError(409, "You're already in the test data.");

  const username = cleanText(body.username, "Username", { required: true, min: 3, max: 30 }).toLowerCase();
  if (!/^[a-z0-9_]+$/.test(username)) throw new HttpError(400, "Usernames can only use letters, numbers and underscores.");
  const firstName = cleanText(body.firstName, "First name", { required: true, max: 50 });
  const lastName = cleanText(body.lastName, "Last name", { required: true, max: 50 });
  const zipCode = cleanText(body.zipCode, "ZIP code", { max: 10 });
  if (zipCode && !/^[0-9A-Za-z -]{3,10}$/.test(zipCode)) throw new HttpError(400, "Enter a valid ZIP code.");
  const bio = cleanText(body.bio, "Bio", { max: 280 });
  const availability = cleanAvailability(body.availability);
  const hobbyIds = await cleanHobbyIds(body.hobbies);

  const [clash] = await db
    .select({ username: appUser.username, email: appUser.email })
    .from(appUser)
    .where(or(eq(appUser.username, username), eq(appUser.email, identity.email)))
    .limit(1);
  if (clash?.username === username) throw new HttpError(409, "That username is taken. Try another.");
  if (clash) throw new HttpError(409, "That email is already in the test data.");

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(appUser)
      .values({ identityId: identity.id, username, email: identity.email, firstName, lastName, zipCode: zipCode || null, source: "signup" })
      .returning({ id: appUser.userId });
    await tx.insert(userProfile).values({ userId: created.id, bio });
    await tx.insert(userAvailability).values({ userId: created.id, ...availability });
    if (hobbyIds.length) await tx.insert(userHobby).values(hobbyIds.map((hobbyId) => ({ userId: created.id, hobbyId })));
  });
}

async function setAvailability(userId: string, body: Record<string, unknown>) {
  const availability = cleanAvailability(body.availability);
  await db
    .insert(userAvailability)
    .values({ userId, ...availability })
    .onConflictDoUpdate({ target: userAvailability.userId, set: availability });
}

async function setHobbies(userId: string, body: Record<string, unknown>) {
  const hobbyIds = await cleanHobbyIds(body.hobbies);
  await db.transaction(async (tx) => {
    const current = await tx.select({ hobbyId: userHobby.hobbyId }).from(userHobby).where(eq(userHobby.userId, userId));
    const have = new Set(current.map((c) => c.hobbyId));
    const removed = [...have].filter((id) => !hobbyIds.includes(id));
    const added = hobbyIds.filter((id) => !have.has(id));
    if (removed.length) {
      await tx.delete(userHobby).where(and(eq(userHobby.userId, userId), inArray(userHobby.hobbyId, removed)));
    }
    if (added.length) await tx.insert(userHobby).values(added.map((hobbyId) => ({ userId, hobbyId })));
  });
}

async function sendFriendRequest(userId: string, body: Record<string, unknown>) {
  const recipientId = typeof body.recipientId === "string" && UUID_RE.test(body.recipientId) ? body.recipientId : "";
  if (!recipientId || recipientId === userId) throw new HttpError(400, "Pick someone else to connect with.");

  const [recipient] = await db.select({ id: appUser.userId }).from(appUser).where(eq(appUser.userId, recipientId)).limit(1);
  if (!recipient) throw new HttpError(404, "That person isn't in the test data.");

  const [blocked] = await db
    .select()
    .from(userBlock)
    .where(
      or(
        and(eq(userBlock.blockerId, userId), eq(userBlock.blockedId, recipientId)),
        and(eq(userBlock.blockerId, recipientId), eq(userBlock.blockedId, userId)),
      ),
    )
    .limit(1);
  if (blocked) throw new HttpError(403, "You can't connect with this person.");

  const [existing] = await db
    .select()
    .from(friendRequest)
    .where(
      and(
        or(
          and(eq(friendRequest.senderId, userId), eq(friendRequest.recipientId, recipientId)),
          and(eq(friendRequest.senderId, recipientId), eq(friendRequest.recipientId, userId)),
        ),
        inArray(friendRequest.fRequestStatus, ["pending", "accepted"]),
      ),
    )
    .limit(1);
  if (existing) return { id: existing.fRequestId, status: existing.fRequestStatus };

  const [created] = await db
    .insert(friendRequest)
    .values({ senderId: userId, recipientId, fRequestStatus: "pending" })
    .returning({ id: friendRequest.fRequestId, status: friendRequest.fRequestStatus });
  return created;
}

/* ---------- Router ---------- */

export default async function handler(req: Request): Promise<Response> {
  const { pathname } = new URL(req.url);
  const route = `${req.method} ${pathname.replace(/\/+$/, "")}`;

  try {
    switch (route) {
      case "GET /api/catalog":
        return json(await catalog());

      case "GET /api/people":
        return json(await people());

      case "GET /api/me":
        return json(await meRecord(await requireIdentity(req)));

      case "POST /api/me": {
        assertSameOriginJson(req);
        const identity = await requireIdentity(req);
        await joinTestData(identity, await readJson(req));
        return json(await meRecord(identity), 201);
      }

      case "PUT /api/me/availability": {
        assertSameOriginJson(req);
        const identity = await requireIdentity(req);
        await setAvailability(await requireMember(identity), await readJson(req));
        return json(await meRecord(identity));
      }

      case "PUT /api/me/hobbies": {
        assertSameOriginJson(req);
        const identity = await requireIdentity(req);
        await setHobbies(await requireMember(identity), await readJson(req));
        return json(await meRecord(identity));
      }

      case "POST /api/friend-requests": {
        assertSameOriginJson(req);
        const identity = await requireIdentity(req);
        return json(await sendFriendRequest(await requireMember(identity), await readJson(req)), 201);
      }

      default:
        return json({ error: "Not found" }, 404);
    }
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    // Unique-constraint races (two signups with the same username at once).
    const pgCode = (err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === "23505") return json({ error: "That username or email is already taken." }, 409);
    console.error(err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}

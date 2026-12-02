/* DAZWMe front end
 * ---------------------------------------------------------------
 * - Log in / sign up with Netlify Identity (@netlify/identity, loaded as an ES module).
 * - People who log in for the first time fill a short profile and are added to
 *   the test data stored in Netlify Database (POST /api/me).
 * - Everyone, including the seeded sample users from /sample_data, comes from
 *   GET /api/people, so new sign-ups appear in other people's matches.
 * - "Explore the demo" shows the same data as the sample user Alex, without saving.
 * - Messages and notifications are a browser-only preview for now.
 */

const IDENTITY_URL = "https://cdn.jsdelivr.net/npm/@netlify/identity@2.0.1/+esm";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_SHORT = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
const DEMO_USER_ID = "d5000000-0000-4000-8000-000000000001"; // Alex, from sample_data/01_app_user.csv

// Every hobby category is a gem. Known categories get their own stone; anything new gets a fallback.
const CATEGORY_STYLE = {
    "Reading and Learning": { gem: "Amber", cut: "gem-octa", icon: "bi-book", color: "#9A6418" },
    "Fitness and Outdoors": { gem: "Emerald", cut: "gem-crystal", icon: "bi-tree", color: "#2F7D4F" },
    "Music and Arts": { gem: "Garnet", cut: "gem-brilliant", icon: "bi-palette", color: "#8E3B32" },
};
const FALLBACK_GEM = { gem: "Topaz", cut: "gem-brilliant", icon: "bi-stars", color: "#A3741F" };
const HOBBY_ICON = {
    Reading: "bi-book-half", History: "bi-bank", Gym: "bi-heart-pulse",
    Hiking: "bi-signpost-split", Guitar: "bi-music-note-beamed", Painting: "bi-brush",
};
// Jewel tones for gem-cut avatars (all dark enough for white initials).
const AVATAR_COLORS = ["#2F7D4F", "#8E3B32", "#9A6418", "#2E6E62", "#5D6B24", "#7A4E2A", "#3F5E2E", "#8A5A12"];

/* ---------- App state ---------- */
const state = {
    mode: "demo",           // "demo" | "member"
    meId: null,
    email: "",
    view: "discover",
    category: "all",
    search: "",
    onlyOverlap: false,
    peopleTab: "matches",
    activeConv: null,
    chatOpen: false,
    categories: [],
    hobbies: [],
    users: [],
    friendRequests: [],
    blocks: [],
    conversations: [],
    messages: [],
    notifications: [],
};

let Identity = null;   // the @netlify/identity module, once loaded
let toast;

/* ---------- Small helpers ---------- */
const $ = (sel) => document.querySelector(sel);
const byId = (list, id) => list.find((x) => x.id === id);
const me = () => byId(state.users, state.meId);
const fullName = (u) => `${u.first} ${u.last}`.trim();
const initials = (u) => ((u.first?.[0] ?? "") + (u.last?.[0] ?? "")).toUpperCase() || "?";
const freeDays = (u) => DAYS.filter((d) => u.availability[d]);
const isDemo = () => state.mode === "demo";

function colorFor(id) {
    let h = 0;
    for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
const catStyle = (cat) => CATEGORY_STYLE[cat?.name] ?? FALLBACK_GEM;
const gemSvg = (style, cls = "gem-mini") => `<svg class="${cls}" style="color:${style.color}" aria-hidden="true"><use href="#${style.cut}"/></svg>`;
const hobbyIcon = (h) => HOBBY_ICON[h.name] ?? catStyle(byId(state.categories, h.cat)).icon;

function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function avatarHtml(u, size = "") {
    return `<span class="avatar ${size}" style="--avatar-bg:${colorFor(u.id)}" aria-hidden="true">${escapeHtml(initials(u))}</span>`;
}

function formatTime(iso) {
    return new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
function formatDate(iso) {
    return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

function notify(message) {
    $("#appToastBody").textContent = message;
    toast.show();
}

function setBusy(form, busy) {
    const btn = form.querySelector("[type=submit]");
    btn.disabled = busy;
    btn.querySelector(".spinner-border")?.classList.toggle("d-none", !busy);
}

function showAlert(el, message, kind = "danger") {
    el.className = `alert alert-${kind}`;
    el.textContent = message;
}
const hideAlert = (el) => el.classList.add("d-none");

/* ---------- API ---------- */
async function api(path, { method = "GET", body } = {}) {
    const send = () => fetch(path, {
        method,
        credentials: "same-origin",
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
    });
    let res = await send();
    // The access token may have just expired: let the Identity client refresh it, then retry once.
    if (res.status === 401 && Identity) {
        await Identity.refreshSession().catch(() => null);
        await Identity.getUser();
        res = await send();
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const err = new Error(data.error || `Request failed (${res.status})`);
        err.status = res.status;
        throw err;
    }
    return data;
}

async function loadIdentity() {
    if (Identity) return Identity;
    try {
        Identity = await import(IDENTITY_URL);
    } catch (err) {
        console.warn("Could not load Netlify Identity", err);
        Identity = null;
    }
    return Identity;
}

/* ---------- Screens ---------- */
function showScreen(name) {
    $("#bootScreen").hidden = true;
    $("#authScreen").hidden = name !== "auth";
    $("#onboardingScreen").hidden = name !== "onboarding";
    $("#appShell").hidden = name !== "app";
    window.scrollTo(0, 0);
}

function showAuthPane(name) {
    for (const pane of ["main", "forgot", "confirm", "reset"]) $(`#authPane-${pane}`).hidden = pane !== name;
    hideAlert($("#authAlert"));
    hideAlert($("#forgotAlert"));
}

/* ---------- Boot ---------- */
async function boot() {
    toast = bootstrap.Toast.getOrCreateInstance($("#appToast"), { delay: 3200 });
    wireEvents();

    const id = await loadIdentity();
    if (id) {
        // Handles links from confirmation, recovery and invite emails.
        try {
            const result = await id.handleAuthCallback();
            if (result?.type === "recovery") {
                showScreen("auth");
                showAuthPane("reset");
                return;
            }
            if (result?.type === "confirmation") sessionStorage.setItem("dz-flash", "Email confirmed. You're logged in.");
        } catch (err) {
            showScreen("auth");
            showAuthPane("main");
            showAlert($("#authAlert"), err.message || "That link has expired. Please try again.");
            return;
        }
        const user = await id.getUser();
        if (user) return enterAsMember();
    }
    showScreen("auth");
    showAuthPane("main");
}

async function enterAsMember() {
    try {
        const [meData] = await Promise.all([api("/api/me"), loadSharedData()]);
        state.email = meData.email;
        if (!meData.joined) return startOnboarding(meData);
        startApp("member", meData.user);
    } catch (err) {
        console.error(err);
        showScreen("auth");
        showAuthPane("main");
        showAlert($("#authAlert"), err.status === 401
            ? "Your session has expired. Please log in again."
            : "We couldn't load your profile. Please try again in a moment.");
    }
}

async function loadSharedData() {
    const [catalog, people] = await Promise.all([api("/api/catalog"), api("/api/people")]);
    state.categories = catalog.categories;
    state.hobbies = catalog.hobbies;
    state.users = people.users;
    state.friendRequests = people.friendRequests;
    state.blocks = people.blocks;
}

async function startDemo() {
    const btn = $("#startDemo");
    btn.disabled = true;
    try {
        await loadSharedData();
        state.email = "alex.demo@example.com";
        startApp("demo");
    } catch (err) {
        console.error(err);
        showAlert($("#authAlert"), "The demo data couldn't be loaded. Please try again.");
    } finally {
        btn.disabled = false;
    }
}

function startApp(mode, memberRecord) {
    state.mode = mode;
    state.view = "discover";
    state.activeConv = null;
    state.chatOpen = false;

    if (mode === "member") {
        state.meId = memberRecord.id;
        // Use the full private record for "me" (the public list hides the last name).
        const idx = state.users.findIndex((u) => u.id === memberRecord.id);
        if (idx >= 0) state.users[idx] = { ...state.users[idx], ...memberRecord };
        else state.users.push(memberRecord);
        state.conversations = [];
        state.messages = [];
        state.notifications = [
            { type: "welcome", text: `Welcome, ${memberRecord.first}! You're part of the DAZWMe test data.`, read: false, at: memberRecord.joinedAt },
        ];
        const incoming = state.friendRequests.filter((r) => r.to === state.meId && r.status === "pending");
        for (const r of incoming) {
            const from = byId(state.users, r.from);
            if (from) state.notifications.push({ type: "friend", text: `${from.first} sent you a friend request.`, read: false, at: new Date().toISOString() });
        }
    } else {
        state.meId = DEMO_USER_ID;
        seedDemoChats();
    }

    $("#demoBanner").hidden = !isDemo();
    $("#modeNote").textContent = isDemo() ? "Demo mode: changes aren't saved" : "Your changes are saved to the test data";
    $("#logoutItem").innerHTML = isDemo()
        ? '<i class="bi bi-box-arrow-in-right me-2"></i>Log in or sign up'
        : '<i class="bi bi-box-arrow-right me-2"></i>Log out';

    showScreen("app");
    // The demo banner takes vertical space; the phone chat layout subtracts it.
    $("#appShell").style.setProperty("--banner-h", `${$("#demoBanner").offsetHeight}px`);
    showView("discover", { scroll: false });

    const flash = sessionStorage.getItem("dz-flash");
    if (flash) { sessionStorage.removeItem("dz-flash"); notify(flash); }
}

// Browser-only chat preview for the demo, matching sample_data/11-13.
function seedDemoChats() {
    const U = (n) => `d5000000-0000-4000-8000-00000000000${n}`;
    const at = (m) => `2026-10-20T12:${String(m).padStart(2, "0")}:00Z`;
    state.conversations = [
        { id: "c401", type: "direct", context: "Reading partners", members: [U(1), U(2)] },
        { id: "c404", type: "group", name: "Demo Weekend Crew", members: [U(1), U(2), U(3), U(4), U(5)] },
    ];
    state.messages = [
        { conv: "c401", from: U(1), text: "Demo conversation 1: What would you like to do together?", at: at(0) },
        { conv: "c401", from: U(2), text: "This is a fictional example reply, for testing only.", at: at(5) },
        { conv: "c404", from: U(1), text: "Demo conversation 4: What would you like to do together?", at: at(0) },
        { conv: "c404", from: U(2), text: "This is a fictional example reply, for testing only.", at: at(5) },
    ];
    state.notifications = [
        { type: "welcome", text: "Welcome to DAZWMe! Save a few hobbies to start matching.", read: false, at: at(0) },
        { type: "friend", text: "Jordan accepted your friend request.", read: false, at: at(10) },
    ];
}

/* ---------- Auth flows ---------- */
function authErrorMessage(err, fallback) {
    if (Identity && err instanceof Identity.MissingIdentityError) {
        return "Log-in isn't available on this copy of the site yet. You can still explore the demo.";
    }
    const msg = String(err?.message ?? "");
    if (/not confirmed|confirm your email/i.test(msg)) return "Please confirm your email first. Check your inbox for the link.";
    if (/invalid_grant|password invalid|no user found/i.test(msg)) return "That email and password don't match. Try again.";
    if (/already (been )?registered/i.test(msg)) return "That email already has an account. Log in instead.";
    // gotrue-js keeps the HTTP status on the original error.
    switch (err?.status ?? err?.cause?.status) {
        case 400:
        case 401: return "That email and password don't match. Try again.";
        case 403: return "Sign-ups are closed right now. Ask the site owner for an invite.";
        case 422: return msg || "Check your email and password and try again.";
        case 429: return "Too many attempts. Please wait a few minutes and try again.";
        default: return msg || fallback;
    }
}

function requireValid(form) {
    form.classList.add("was-validated");
    return form.checkValidity();
}

async function handleLogin(e) {
    e.preventDefault();
    const form = e.currentTarget;
    hideAlert($("#authAlert"));
    if (!requireValid(form)) return;
    setBusy(form, true);
    try {
        const id = await loadIdentity();
        if (!id) throw new Error("Log-in couldn't load. Check your connection and try again.");
        await id.login($("#loginEmail").value.trim(), $("#loginPassword").value);
        form.reset();
        form.classList.remove("was-validated");
        await enterAsMember();
    } catch (err) {
        showAlert($("#authAlert"), authErrorMessage(err, "Log-in failed. Please try again."));
    } finally {
        setBusy(form, false);
    }
}

async function handleSignup(e) {
    e.preventDefault();
    const form = e.currentTarget;
    hideAlert($("#authAlert"));
    if (!requireValid(form)) return;
    setBusy(form, true);
    const email = $("#signupEmail").value.trim();
    const password = $("#signupPassword").value;
    try {
        const id = await loadIdentity();
        if (!id) throw new Error("Sign-up couldn't load. Check your connection and try again.");
        const user = await id.signup(email, password, { full_name: $("#signupName").value.trim() });
        form.reset();
        form.classList.remove("was-validated");
        if (user.emailVerified || user.confirmedAt) {
            // Auto-confirmed: the account is ready, so start a session right away.
            await id.login(email, password);
            await enterAsMember();
        } else {
            $("#confirmEmail").textContent = email;
            showAuthPane("confirm");
        }
    } catch (err) {
        showAlert($("#authAlert"), authErrorMessage(err, "Sign-up failed. Please try again."));
    } finally {
        setBusy(form, false);
    }
}

async function handleForgot(e) {
    e.preventDefault();
    const form = e.currentTarget;
    hideAlert($("#forgotAlert"));
    if (!requireValid(form)) return;
    setBusy(form, true);
    try {
        const id = await loadIdentity();
        await id.requestPasswordRecovery($("#forgotEmail").value.trim());
        showAlert($("#forgotAlert"), "If that email has an account, a reset link is on its way.", "success");
    } catch (err) {
        showAlert($("#forgotAlert"), err?.status === 429
            ? "A reset email was sent recently. Check your inbox, or try again in 15 minutes."
            : authErrorMessage(err, "We couldn't send the email. Please try again."));
    } finally {
        setBusy(form, false);
    }
}

async function handleReset(e) {
    e.preventDefault();
    const form = e.currentTarget;
    hideAlert($("#resetAlert"));
    if (!requireValid(form)) return;
    setBusy(form, true);
    try {
        await Identity.updateUser({ password: $("#resetPassword").value });
        sessionStorage.setItem("dz-flash", "Password updated.");
        await enterAsMember();
    } catch (err) {
        showAlert($("#resetAlert"), authErrorMessage(err, "We couldn't update your password."));
    } finally {
        setBusy(form, false);
    }
}

async function logout() {
    if (!isDemo() || !$("#onboardingScreen").hidden) {
        try { await Identity?.logout(); } catch (err) { console.warn(err); }
    }
    bootstrap.Modal.getInstance($("#personModal"))?.hide();
    bootstrap.Offcanvas.getInstance($("#notificationsPanel"))?.hide();
    state.meId = null;
    state.mode = "demo";
    showScreen("auth");
    showAuthPane("main");
    bootstrap.Tab.getOrCreateInstance($("#tab-login")).show();
}

/* ---------- Onboarding: join the test data ---------- */
function suggestUsername(meData) {
    const base = (meData.name || meData.email.split("@")[0]).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    return (base || "dazwmer").slice(0, 24);
}

function startOnboarding(meData) {
    const [first = "", ...rest] = (meData.name || "").trim().split(/\s+/);
    $("#onboardEmail").textContent = meData.email;
    $("#obFirst").value = first;
    $("#obLast").value = rest.join(" ");
    $("#obUsername").value = suggestUsername(meData);
    $("#obBioCount").textContent = `${$("#obBio").value.length} / 280`;
    hideAlert($("#onboardAlert"));

    $("#obHobbies").innerHTML = state.hobbies.map((h) => `
        <input type="checkbox" class="btn-check" id="ob-h-${h.id}" value="${h.id}" autocomplete="off">
        <label class="btn chip" for="ob-h-${h.id}">${gemSvg(catStyle(byId(state.categories, h.cat)))}${escapeHtml(h.name)}</label>`).join("");
    $("#obDays").innerHTML = dayToggles("ob", {});
    showScreen("onboarding");
}

async function handleOnboard(e) {
    e.preventDefault();
    const form = e.currentTarget;
    hideAlert($("#onboardAlert"));
    if (!requireValid(form)) {
        form.querySelector(":invalid")?.focus();
        return;
    }
    setBusy(form, true);
    try {
        const body = {
            firstName: $("#obFirst").value,
            lastName: $("#obLast").value,
            username: $("#obUsername").value,
            zipCode: $("#obZip").value,
            bio: $("#obBio").value,
            hobbies: [...document.querySelectorAll("#obHobbies .btn-check:checked")].map((b) => b.value),
            availability: readDayToggles("ob"),
        };
        const meData = await api("/api/me", { method: "POST", body });
        await loadSharedData();
        sessionStorage.setItem("dz-flash", "You're in! You've been added to the test data.");
        startApp("member", meData.user);
    } catch (err) {
        showAlert($("#onboardAlert"), err.message);
        $("#onboardAlert").scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
        setBusy(form, false);
    }
}

/* ---------- Navigation ---------- */
function showView(name, { scroll = true } = {}) {
    state.view = name;
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("d-none", v.id !== `view-${name}`));
    document.querySelectorAll(".app-navbar .nav-link[data-view], .bottom-tabs .tab").forEach((link) => {
        const isActive = link.dataset.view === name;
        link.classList.toggle("active", isActive);
        if (isActive) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    render();
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- Matching ---------- */
function relationship(otherId) {
    const reqs = state.friendRequests.filter((r) =>
        (r.from === state.meId && r.to === otherId) || (r.to === state.meId && r.from === otherId));
    if (reqs.some((r) => r.status === "accepted")) return "friends";
    const pending = reqs.find((r) => r.status === "pending");
    if (pending) return pending.from === state.meId ? "sent" : "received";
    return "none";
}

function isBlocked(otherId) {
    return state.blocks.some((b) => (b.blocker === otherId && b.blocked === state.meId) || (b.blocker === state.meId && b.blocked === otherId));
}

function matchesFor() {
    const mine = me();
    return state.users
        .filter((u) => u.id !== state.meId && !isBlocked(u.id))
        .map((u) => {
            const shared = u.hobbies.filter((h) => mine.hobbies.includes(h));
            const overlap = DAYS.filter((d) => u.availability[d] && mine.availability[d]);
            const score = Math.min(100, Math.round(shared.length * 35 + overlap.length * 10));
            return { user: u, shared, overlap, score };
        })
        .sort((a, b) => b.score - a.score);
}

/* ---------- Discover ---------- */
function renderStats() {
    $("#statSaved").textContent = me().hobbies.length;
    $("#statFree").textContent = freeDays(me()).length;
    $("#statMatches").textContent = matchesFor().filter((m) => m.shared.length > 0).length;
}

function renderCategories() {
    const chips = [{ id: "all", name: "All" }, ...state.categories];
    $("#categoryFilters").innerHTML = chips.map((c) => `
        <button type="button" class="btn chip ${state.category === c.id ? "active" : ""}" data-category="${c.id}"
                aria-pressed="${state.category === c.id}">
            ${c.id !== "all" ? gemSvg(catStyle(c)) : '<svg class="gem-mini gem-mini-all" aria-hidden="true"><use href="#sparkle"/></svg>'}${escapeHtml(c.name)}
        </button>`).join("");
}

function renderHobbies() {
    const q = state.search.trim().toLowerCase();
    const list = state.hobbies.filter((h) =>
        (state.category === "all" || h.cat === state.category) &&
        (!q || h.name.toLowerCase().includes(q) || h.desc.toLowerCase().includes(q)));

    if (!list.length) {
        $("#hobbyGrid").innerHTML = `
            <div class="col-12"><div class="text-center py-5 text-body-secondary">
                <i class="bi bi-search display-6 d-block mb-2"></i>
                No hobbies match “${escapeHtml(state.search)}”. Try another word or category.
            </div></div>`;
        return;
    }

    $("#hobbyGrid").innerHTML = list.map((h, i) => {
        const cat = byId(state.categories, h.cat);
        const saved = me().hobbies.includes(h.id);
        const fans = state.users.filter((u) => u.id !== state.meId && u.hobbies.includes(h.id)).length;
        return `
        <div class="col-sm-6 col-xl-4">
            <div class="card hobby-card h-100 ${saved ? "saved" : ""}" style="--cat-color:${catStyle(cat).color}; animation-delay:${i * 40}ms">
                <div class="card-body d-flex flex-column">
                    <div class="d-flex align-items-start gap-3 mb-3">
                        <div class="hobby-icon"><i class="bi ${hobbyIcon(h)}"></i></div>
                        <div class="flex-grow-1 min-w-0">
                            <h3 class="h5 fw-bold mb-1">${escapeHtml(h.name)}</h3>
                            <span class="badge badge-cat rounded-pill text-wrap">${gemSvg(catStyle(cat))}${escapeHtml(catStyle(cat).gem)} · ${escapeHtml(cat?.name ?? "")}</span>
                        </div>
                    </div>
                    <p class="text-body-secondary flex-grow-1">${escapeHtml(h.desc)}</p>
                    <div class="d-flex justify-content-between align-items-center gap-2">
                        <small class="text-body-secondary"><i class="bi bi-people me-1"></i>${fans} ${fans === 1 ? "person" : "people"}</small>
                        <button type="button" class="btn btn-sm ${saved ? "btn-gold" : "btn-outline-primary"}" data-toggle-hobby="${h.id}"
                                aria-pressed="${saved}">
                            <i class="bi ${saved ? "bi-heart-fill" : "bi-heart"} me-1"></i>${saved ? "Saved" : "Save"}
                        </button>
                    </div>
                </div>
            </div>
        </div>`;
    }).join("");
}

async function toggleHobby(id) {
    const mine = me();
    const hobby = byId(state.hobbies, id);
    const before = mine.hobbies.slice();
    const removing = mine.hobbies.includes(id);
    mine.hobbies = removing ? mine.hobbies.filter((h) => h !== id) : [...mine.hobbies, id];
    render();

    if (!isDemo()) {
        try {
            await api("/api/me/hobbies", { method: "PUT", body: { hobbies: mine.hobbies } });
        } catch (err) {
            mine.hobbies = before;
            render();
            return notify(`Couldn't save that change: ${err.message}`);
        }
    }
    notify(removing ? `Removed ${hobby.name} from your hobbies.` : `Saved ${hobby.name}! We'll find people who love it too.`);
}

/* ---------- People ---------- */
function dayDots(u) {
    return `<div class="day-dots" aria-label="Free days: ${freeDays(u).map((d) => DAY_SHORT[d]).join(", ") || "none"}">${DAYS.map((d) => {
        const cls = u.availability[d] && me().availability[d] ? "both" : u.availability[d] ? "on" : "";
        return `<span class="day-dot ${cls}" title="${DAY_SHORT[d]}" aria-hidden="true">${DAY_SHORT[d][0]}</span>`;
    }).join("")}</div>`;
}

function relationshipButton(u, extraClass = "btn-sm") {
    const rel = relationship(u.id);
    if (rel === "friends") return `<button class="btn ${extraClass} btn-outline-primary" data-message="${u.id}"><i class="bi bi-chat-dots me-1"></i>Message</button>`;
    if (rel === "sent") return `<button class="btn ${extraClass} btn-light" disabled><i class="bi bi-hourglass-split me-1"></i>Requested</button>`;
    if (rel === "received") return `<button class="btn ${extraClass} btn-light" disabled><i class="bi bi-envelope-heart me-1"></i>Wants to connect</button>`;
    return `<button class="btn ${extraClass} btn-primary" data-add-friend="${u.id}"><i class="bi bi-person-plus me-1"></i>Connect</button>`;
}

function sourceBadge(u) {
    if (u.id === state.meId) return '<span class="badge rounded-pill text-bg-primary">You</span>';
    return u.source === "signup"
        ? '<span class="badge rounded-pill badge-new">Joined via app</span>'
        : '<span class="badge rounded-pill badge-cat">Sample</span>';
}

function renderPeople() {
    $("#peopleCount").textContent = state.users.length;
    $("#overlapSwitch").classList.toggle("d-none", state.peopleTab !== "matches");
    $("#peopleSubtitle").textContent = state.peopleTab === "matches"
        ? "Ranked by shared hobbies and overlapping free days."
        : "Everyone in the test data: the sample users plus anyone who has signed up.";

    if (state.peopleTab === "all") return renderEveryone();

    let matches = matchesFor();
    if (state.onlyOverlap) matches = matches.filter((m) => m.overlap.length > 0);

    if (!matches.length) {
        $("#peopleGrid").innerHTML = `<div class="col-12 text-center py-5 text-body-secondary">
            <i class="bi bi-calendar-x display-6 d-block mb-2"></i>Nobody shares your free days yet. Try adding more days on your <a href="#" data-view="availability">availability</a>.</div>`;
        return;
    }

    $("#peopleGrid").innerHTML = matches.map(({ user: u, shared, score }, i) => `
        <div class="col-md-6 col-xl-4">
            <div class="card person-card h-100" style="animation-delay:${i * 50}ms">
                <div class="card-body d-flex flex-column">
                    <div class="d-flex align-items-center gap-3 mb-3">
                        ${avatarHtml(u)}
                        <div class="flex-grow-1 min-w-0">
                            <h3 class="h6 fw-bold mb-0 text-truncate">
                                <a href="#" class="stretched-link text-reset text-decoration-none" data-person="${u.id}">${escapeHtml(u.first)}</a>
                                ${relationship(u.id) === "friends" ? '<i class="bi bi-patch-check-fill text-primary ms-1" title="Friend"></i>' : ""}
                            </h3>
                            <small class="text-body-secondary d-block text-truncate">@${escapeHtml(u.username)}</small>
                        </div>
                        <span class="fw-bold text-primary">${score}%</span>
                    </div>
                    <div class="progress match-meter mb-3" role="progressbar" aria-label="Match score" aria-valuenow="${score}" aria-valuemin="0" aria-valuemax="100">
                        <div class="progress-bar" style="width:${score}%"></div>
                    </div>
                    <div class="d-flex flex-wrap gap-1 mb-3 flex-grow-1 align-content-start">
                        ${u.hobbies.map((hid) => {
                            const h = byId(state.hobbies, hid);
                            return h ? `<span class="badge rounded-pill ${shared.includes(hid) ? "text-bg-primary" : "badge-cat"}">${escapeHtml(h.name)}</span>` : "";
                        }).join("") || '<span class="small text-body-secondary">No hobbies yet</span>'}
                    </div>
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                        ${dayDots(u)}
                        <span class="position-relative" style="z-index:2">${relationshipButton(u)}</span>
                    </div>
                </div>
            </div>
        </div>`).join("");
}

function renderEveryone() {
    const users = state.users.slice().sort((a, b) => (b.id === state.meId) - (a.id === state.meId) || new Date(b.joinedAt) - new Date(a.joinedAt));
    $("#peopleGrid").innerHTML = `
        <div class="col-12">
            <div class="card border-0 shadow-sm">
                <ul class="list-group list-group-flush everyone-list">
                    ${users.map((u) => `
                    <li class="list-group-item d-flex align-items-center gap-3 py-3">
                        ${avatarHtml(u)}
                        <div class="flex-grow-1 min-w-0">
                            <div class="d-flex flex-wrap align-items-center gap-2">
                                <span class="fw-bold">${escapeHtml(u.id === state.meId ? fullName(u) : `${u.first} ${u.last}`)}</span>
                                ${sourceBadge(u)}
                            </div>
                            <small class="text-body-secondary d-block text-truncate">@${escapeHtml(u.username)} · ${u.hobbies.length} hobb${u.hobbies.length === 1 ? "y" : "ies"} · ${freeDays(u).length} free day${freeDays(u).length === 1 ? "" : "s"}</small>
                        </div>
                        <small class="text-body-secondary text-nowrap d-none d-sm-block">Added ${formatDate(u.joinedAt)}</small>
                    </li>`).join("")}
                </ul>
            </div>
        </div>`;
}

function openPerson(id) {
    const m = matchesFor().find((x) => x.user.id === id);
    if (!m) return;
    const u = m.user;
    $("#personModalBody").innerHTML = `
        <div class="mb-3">${avatarHtml(u, "avatar-lg")}</div>
        <h2 class="h4 fw-bold mb-0" id="personModalTitle">${escapeHtml(u.first)}</h2>
        <p class="text-body-secondary mb-2">@${escapeHtml(u.username)}</p>
        <div class="mb-3">${sourceBadge(u)}</div>
        <p>${escapeHtml(u.bio || "No bio yet.")}</p>
        <div class="row g-2 text-start my-3">
            <div class="col-6"><div class="stat-tile text-center"><div class="stat-num">${m.shared.length}</div><div class="stat-label">Shared hobbies</div></div></div>
            <div class="col-6"><div class="stat-tile text-center"><div class="stat-num">${m.overlap.length}</div><div class="stat-label">Days in common</div></div></div>
        </div>
        ${m.overlap.length ? `<p class="small text-body-secondary mb-3">You're both free on ${m.overlap.map((d) => DAY_SHORT[d]).join(", ")}.</p>` : ""}
        <div class="d-grid">${relationshipButton(u, "btn-lg")}</div>`;
    bootstrap.Modal.getOrCreateInstance($("#personModal")).show();
}

async function addFriend(id, button) {
    const person = byId(state.users, id);
    if (button) button.disabled = true;
    try {
        if (isDemo()) {
            state.friendRequests.push({ id: `local-${Date.now()}`, from: state.meId, to: id, status: "pending" });
        } else {
            const created = await api("/api/friend-requests", { method: "POST", body: { recipientId: id } });
            state.friendRequests.push({ id: created.id, from: state.meId, to: id, status: created.status });
        }
        notify(`Friend request sent to ${person.first}.`);
    } catch (err) {
        notify(`Couldn't send the request: ${err.message}`);
    }
    render();
    if ($("#personModal").classList.contains("show")) openPerson(id);
}

function messagePerson(id) {
    let conv = state.conversations.find((c) => c.type === "direct" && c.members.includes(state.meId) && c.members.includes(id));
    if (!conv) {
        conv = { id: `c${Date.now()}`, type: "direct", context: "New chat", members: [state.meId, id] };
        state.conversations.push(conv);
    }
    state.activeConv = conv.id;
    state.chatOpen = true;
    bootstrap.Modal.getInstance($("#personModal"))?.hide();
    showView("messages");
}

/* ---------- Messages ---------- */
function myConversations() {
    return state.conversations.filter((c) => c.members.includes(state.meId));
}

function convTitle(c) {
    if (c.type === "group") return c.name;
    const other = byId(state.users, c.members.find((m) => m !== state.meId));
    return other ? fullName(other) : "Chat";
}

function convAvatar(c) {
    if (c.type === "group") return `<span class="avatar" style="--avatar-bg:var(--dz-garnet)" aria-hidden="true"><i class="bi bi-people-fill"></i></span>`;
    const other = byId(state.users, c.members.find((m) => m !== state.meId));
    return other ? avatarHtml(other) : "";
}

function renderMessages() {
    const convs = myConversations();
    if (!state.activeConv && convs.length) state.activeConv = convs[0].id;
    $("#chatCard").classList.toggle("show-chat", state.chatOpen);

    $("#conversationList").innerHTML = convs.length ? convs.map((c) => {
        const last = state.messages.filter((m) => m.conv === c.id).at(-1);
        return `
        <button type="button" class="list-group-item list-group-item-action d-flex gap-3 align-items-center ${c.id === state.activeConv ? "active" : ""}"
                data-conv="${c.id}" ${c.id === state.activeConv ? 'aria-current="true"' : ""}>
            ${convAvatar(c)}
            <div class="text-start min-w-0 flex-grow-1">
                <div class="fw-semibold text-truncate">${escapeHtml(convTitle(c))}</div>
                <small class="text-body-secondary d-block text-truncate">${last ? escapeHtml(last.text) : "Say hi"}</small>
            </div>
            <i class="bi bi-chevron-right text-body-secondary d-md-none"></i>
        </button>`;
    }).join("") : `<div class="text-center text-body-secondary p-4">
            <i class="bi bi-chat-heart display-6 d-block mb-2"></i>
            No chats yet. Connect with someone on <a href="#" data-view="people">People</a>, then message them once they accept.
        </div>`;

    const c = byId(state.conversations, state.activeConv);
    $("#chatForm").classList.toggle("d-none", !c);
    if (!c) {
        $("#chatHeader").innerHTML = "";
        $("#chatBody").innerHTML = `<p class="text-center text-body-secondary py-5">Pick a conversation to start chatting.</p>`;
        return;
    }

    const subtitle = c.type === "group"
        ? c.members.map((id) => byId(state.users, id)?.first).filter(Boolean).join(", ")
        : c.context;
    $("#chatHeader").innerHTML = `${convAvatar(c)}<div class="min-w-0"><div class="fw-bold text-truncate">${escapeHtml(convTitle(c))}</div><small class="text-body-secondary d-block text-truncate">${escapeHtml(subtitle)}</small></div>`;

    const msgs = state.messages.filter((m) => m.conv === c.id);
    $("#chatBody").innerHTML = msgs.length ? msgs.map((m) => {
        const mine = m.from === state.meId;
        const sender = byId(state.users, m.from) ?? { id: m.from, first: "?", last: "" };
        return `
        <div class="d-flex mb-3 ${mine ? "justify-content-end" : "gap-2"}">
            ${mine ? "" : avatarHtml(sender, "avatar-sm")}
            <div class="bubble-wrap ${mine ? "text-end" : ""}">
                <div class="bubble ${mine ? "me" : "them"} d-inline-block text-start">${escapeHtml(m.text)}</div>
                <div class="bubble-meta mt-1">${mine ? "You" : escapeHtml(sender.first)} · ${formatTime(m.at)}</div>
            </div>
        </div>`;
    }).join("") : `<p class="text-center text-body-secondary py-5">No messages yet. Break the ice!</p>`;
    $("#chatBody").scrollTop = $("#chatBody").scrollHeight;
}

function sendMessage(text) {
    state.messages.push({ conv: state.activeConv, from: state.meId, text, at: new Date().toISOString() });
    renderMessages();
}

/* ---------- Availability ---------- */
function dayToggles(prefix, availability) {
    return DAYS.map((d) => `
        <div class="day-toggle">
            <input type="checkbox" class="btn-check" id="${prefix}-day-${d}" name="${d}" ${availability[d] ? "checked" : ""} autocomplete="off">
            <label class="btn day-btn" for="${prefix}-day-${d}">${DAY_SHORT[d]}<small>${availability[d] ? "Free" : "Busy"}</small></label>
        </div>`).join("");
}

function readDayToggles(prefix) {
    return Object.fromEntries(DAYS.map((d) => [d, $(`#${prefix}-day-${d}`).checked]));
}

function renderAvailability() {
    $("#dayGrid").innerHTML = dayToggles("av", me().availability);
}

function applyPreset(preset) {
    DAYS.forEach((d, i) => {
        const box = $(`#av-day-${d}`);
        box.checked = preset === "weekends" ? i >= 5 : preset === "weekdays" ? i < 5 : false;
        box.nextElementSibling.querySelector("small").textContent = box.checked ? "Free" : "Busy";
    });
}

async function saveAvailability(form) {
    const next = readDayToggles("av");
    if (!isDemo()) {
        setBusy(form, true);
        try {
            await api("/api/me/availability", { method: "PUT", body: { availability: next } });
        } catch (err) {
            return notify(`Couldn't save your week: ${err.message}`);
        } finally {
            setBusy(form, false);
        }
    }
    me().availability = next;
    const n = freeDays(me()).length;
    notify(n ? `Availability saved: free ${n} day${n === 1 ? "" : "s"} a week.` : "Availability saved. You're marked busy all week.");
    render();
}

/* ---------- Profile ---------- */
function renderProfile() {
    const u = me();
    $("#profileAvatar").textContent = initials(u);
    $("#profileAvatar").style.setProperty("--avatar-bg", colorFor(u.id));
    $("#profileTitle").textContent = isDemo() ? `${u.first} ${u.last}` : fullName(u);
    $("#profileHandle").textContent = `@${u.username}`;
    $("#profileBio").textContent = u.bio || "No bio yet.";
    $("#profileHobbies").innerHTML = u.hobbies.length
        ? u.hobbies.map((id) => byId(state.hobbies, id)).filter(Boolean)
            .map((h) => `<span class="badge rounded-pill text-bg-primary fs-6 fw-semibold">${escapeHtml(h.name)}</span>`).join("")
        : `<span class="text-body-secondary">No hobbies saved yet. <a href="#" data-view="discover">Browse hobbies</a></span>`;
    const days = freeDays(u);
    $("#profileDays").innerHTML = days.length
        ? days.map((d) => `<span class="badge rounded-pill badge-cat fs-6">${DAY_SHORT[d]}</span>`).join("")
        : `<span class="text-body-secondary">Busy all week. <a href="#" data-view="availability">Set availability</a></span>`;

    $("#profileRecord").innerHTML = isDemo()
        ? `<div class="d-flex gap-3 align-items-start">
               <i class="bi bi-database fs-4 text-primary"></i>
               <div><div class="fw-bold">Sample user (demo)</div>
               <div class="small text-body-secondary">Alex is one of the fictional records from the sample data. <a href="#" data-logout>Sign up</a> to add yourself to the test data.</div></div>
           </div>`
        : `<div class="d-flex gap-3 align-items-start">
               <i class="bi bi-database-check fs-4 text-primary"></i>
               <div class="min-w-0">
                   <div class="fw-bold">You're in the test data</div>
                   <div class="small text-body-secondary">Added ${formatDate(u.joinedAt)} · signed in as ${escapeHtml(state.email)}</div>
                   <div class="small text-body-secondary text-break">Record ID: <code>${escapeHtml(u.id)}</code></div>
               </div>
           </div>`;
}

/* ---------- Notifications ---------- */
function renderNotifications() {
    const list = state.notifications.slice().reverse();
    const unread = list.filter((n) => !n.read).length;
    const badge = $("#notifBadge");
    badge.textContent = unread;
    badge.classList.toggle("d-none", unread === 0);

    $("#notificationList").innerHTML = list.length ? list.map((n) => `
        <div class="list-group-item py-3 ${n.read ? "" : "notif-unread"}">
            <div class="d-flex gap-3">
                <i class="bi ${n.type === "friend" ? "bi-person-check" : "bi-stars"} fs-4 text-primary"></i>
                <div>
                    <div>${escapeHtml(n.text)}</div>
                    <small class="text-body-secondary">${formatTime(n.at)}</small>
                </div>
            </div>
        </div>`).join("") : `<p class="text-center text-body-secondary p-4">You're all caught up.</p>`;
}

/* ---------- Render ---------- */
function render() {
    const u = me();
    if (!u) return;
    $("#meAvatar").textContent = initials(u);
    $("#meAvatar").style.setProperty("--avatar-bg", colorFor(u.id));
    $("#meName").textContent = isDemo() ? `${u.first} ${u.last}` : fullName(u);
    $("#meEmail").textContent = state.email;
    $("#heroName").textContent = u.first;

    renderStats();
    renderNotifications();
    if (state.view === "discover") { renderCategories(); renderHobbies(); }
    if (state.view === "people") renderPeople();
    if (state.view === "messages") renderMessages();
    if (state.view === "availability") renderAvailability();
    if (state.view === "profile") renderProfile();
}

/* ---------- Events ---------- */
function wireEvents() {
    document.addEventListener("click", (e) => {
        const t = e.target.closest("[data-view],[data-category],[data-toggle-hobby],[data-person],[data-add-friend],[data-message],[data-conv],[data-preset],[data-logout],[data-auth-pane],[data-reveal]");
        if (!t) return;

        if (t.dataset.logout !== undefined) { e.preventDefault(); logout(); }
        else if (t.dataset.authPane) { e.preventDefault(); showAuthPane(t.dataset.authPane); }
        else if (t.dataset.reveal) {
            const input = document.getElementById(t.dataset.reveal);
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            t.innerHTML = `<i class="bi ${show ? "bi-eye-slash" : "bi-eye"}"></i>`;
            t.setAttribute("aria-label", show ? "Hide password" : "Show password");
        }
        else if (t.dataset.view) {
            e.preventDefault();
            bootstrap.Modal.getInstance($("#personModal"))?.hide();
            if (t.dataset.view === "messages" && t.closest(".bottom-tabs, .app-navbar")) state.chatOpen = false;
            showView(t.dataset.view);
        }
        else if (t.dataset.category) { state.category = t.dataset.category; renderCategories(); renderHobbies(); }
        else if (t.dataset.toggleHobby) toggleHobby(t.dataset.toggleHobby);
        else if (t.dataset.person) { e.preventDefault(); openPerson(t.dataset.person); }
        else if (t.dataset.addFriend) { e.stopPropagation(); addFriend(t.dataset.addFriend, t); }
        else if (t.dataset.message) { e.stopPropagation(); messagePerson(t.dataset.message); }
        else if (t.dataset.conv) { state.activeConv = t.dataset.conv; state.chatOpen = true; renderMessages(); $("#chatText").focus({ preventScroll: true }); }
        else if (t.dataset.preset) applyPreset(t.dataset.preset);
    });

    // Auth
    $("#pane-login").addEventListener("submit", handleLogin);
    $("#pane-signup").addEventListener("submit", handleSignup);
    $("#authPane-forgot").addEventListener("submit", handleForgot);
    $("#authPane-reset").addEventListener("submit", handleReset);
    $("#startDemo").addEventListener("click", startDemo);
    document.querySelectorAll(".auth-tabs [data-bs-toggle]").forEach((tab) =>
        tab.addEventListener("shown.bs.tab", () => hideAlert($("#authAlert"))));

    // Onboarding
    $("#onboardForm").addEventListener("submit", handleOnboard);
    $("#obBio").addEventListener("input", (e) => { $("#obBioCount").textContent = `${e.target.value.length} / 280`; });
    $("#obUsername").addEventListener("input", (e) => { e.target.value = e.target.value.replace(/[^A-Za-z0-9_]/g, ""); });

    // Day toggles (onboarding + availability) update their Free/Busy label.
    document.addEventListener("change", (e) => {
        if (e.target.matches(".day-toggle .btn-check")) {
            e.target.nextElementSibling.querySelector("small").textContent = e.target.checked ? "Free" : "Busy";
        }
    });

    // App
    $("#hobbySearch").addEventListener("input", (e) => { state.search = e.target.value; renderHobbies(); });
    $("#onlyOverlap").addEventListener("change", (e) => { state.onlyOverlap = e.target.checked; renderPeople(); });
    document.querySelectorAll("input[name=peopleTab]").forEach((r) =>
        r.addEventListener("change", (e) => { state.peopleTab = e.target.value; renderPeople(); }));
    $("#availabilityForm").addEventListener("submit", (e) => { e.preventDefault(); saveAvailability(e.currentTarget); });

    $("#chatBack").addEventListener("click", () => { state.chatOpen = false; renderMessages(); });
    $("#chatForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const input = $("#chatText");
        const text = input.value.trim();
        if (!text || !state.activeConv) return;
        sendMessage(text);
        input.value = "";
    });

    // Opening the notifications panel marks everything as read.
    $("#notificationsPanel").addEventListener("shown.bs.offcanvas", () => {
        state.notifications.forEach((n) => { n.read = true; });
        $("#notifBadge").classList.add("d-none");
    });
    $("#notificationsPanel").addEventListener("hidden.bs.offcanvas", renderNotifications);
}

boot();

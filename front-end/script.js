/* DAZWMe front end
 * ---------------------------------------------------------------
 * - Log in / sign up with Netlify Identity (@netlify/identity, loaded as an ES module).
 * - New members build a profile (name, address, phone, email, hobbies, optional
 *   photo, free time slots). It is saved to Netlify Database through POST /api/me.
 * - Matches come from a database search (GET /api/matches): same hobby, same area
 *   (ZIP), and the same day + time slot.
 * - Friend requests and Hi Gems, friendships, chats and notifications are all
 *   stored in the database. The server enforces every rule; this file just shows them.
 * - "Explore the demo" is a read-only view of the sample data as Alex.
 */

const IDENTITY_URL = "https://cdn.jsdelivr.net/npm/@netlify/identity@2.0.1/+esm";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_SHORT = {
    monday: "Mon",
    tuesday: "Tue",
    wednesday: "Wed",
    thursday: "Thu",
    friday: "Fri",
    saturday: "Sat",
    sunday: "Sun"
};
const DAY_LONG = {
    monday: "Monday",
    tuesday: "Tuesday",
    wednesday: "Wednesday",
    thursday: "Thursday",
    friday: "Friday",
    saturday: "Saturday",
    sunday: "Sunday"
};
const SLOTS = ["morning", "afternoon", "night"];
const SLOT_NAME = {morning: "Morning", afternoon: "Afternoon", night: "Night"};
const SLOT_TIME = {morning: "8 am – 12 pm", afternoon: "12 pm – 5 pm", night: "5 pm – 10 pm or later"};
const SLOT_TIME_SHORT = {morning: "8a–12p", afternoon: "12–5p", night: "5–10p+"};
const SLOT_ICON = {morning: "bi-sunrise", afternoon: "bi-sun", night: "bi-moon-stars"};
const HI_GEM_DEFAULT = "Hi! 💎 Want to hang out sometime?";

// Every hobby category is a gem. Known categories get their own stone; anything new gets a fallback.
const CATEGORY_STYLE = {
    "Reading and Learning": {gem: "Amber", cut: "gem-octa", icon: "bi-book", color: "#9A6418"},
    "Fitness and Outdoors": {gem: "Emerald", cut: "gem-crystal", icon: "bi-tree", color: "#2F7D4F"},
    "Music and Arts": {gem: "Garnet", cut: "gem-brilliant", icon: "bi-palette", color: "#8E3B32"},
};
const FALLBACK_GEM = {gem: "Topaz", cut: "gem-brilliant", icon: "bi-stars", color: "#A3741F"};
const HOBBY_ICON = {
    Reading: "bi-book-half", History: "bi-bank", Gym: "bi-heart-pulse",
    Hiking: "bi-signpost-split", Guitar: "bi-music-note-beamed", Painting: "bi-brush",
};
// Jewel tones for gem-cut avatars (all dark enough for white initials).
const AVATAR_COLORS = ["#2F7D4F", "#8E3B32", "#9A6418", "#2E6E62", "#5D6B24", "#7A4E2A", "#3F5E2E", "#8A5A12"];

/* ---------- App state ---------- */
const state = {
    demo: false,
    email: "",
    me: null,               // my full (private) record
    complete: false,
    hiGems: {limit: 3, used: 0, remaining: 3, resetsAt: null},
    view: "discover",
    category: "all",
    search: "",
    categories: [],
    hobbies: [],
    matches: [],
    defaultMatchCount: 0,
    matchQuery: null,
    matchesLoading: false,
    matchesError: "",
    invites: {incoming: [], outgoing: []},
    conversations: [],
    messages: {},           // conversationId -> [{ id, from, text, at }]
    activeConv: null,
    chatOpen: false,
    notifications: [],
    profileMode: "join",    // join | complete | edit
    pendingPhoto: null,     // Blob to upload, "remove", or null
    hiGemTarget: null,
};

let Identity = null;   // the @netlify/identity module, once loaded
let toast;
let pollTimer = null;
let chatTimer = null;

/* ---------- Small helpers ---------- */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const byId = (list, id) => list.find((x) => x.id === id);
const fullName = (u) => `${u.first} ${u.last}`.trim();
const initials = (u) => ((u.first?.[0] ?? "") + (u.last?.[0] ?? "")).toUpperCase() || "?";
const isDemo = () => state.demo;
const slotLabel = (key) => {
    const [d, s] = key.split(":");
    return `${DAY_SHORT[d]} ${SLOT_NAME[s]}`;
};
const slotSort = (a, b) => {
    const [da, sa] = a.split(":"), [db, sb] = b.split(":");
    return DAYS.indexOf(da) - DAYS.indexOf(db) || SLOTS.indexOf(sa) - SLOTS.indexOf(sb);
};

function colorFor(id) {
    let h = 0;
    for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

const catStyle = (cat) => CATEGORY_STYLE[cat?.name] ?? FALLBACK_GEM;
const gemSvg = (style, cls = "gem-mini") => `<svg class="${cls}" style="color:${style.color}" aria-hidden="true"><use href="#${style.cut}"/></svg>`;
const hobbyIcon = (h) => HOBBY_ICON[h.name] ?? catStyle(byId(state.categories, h.cat)).icon;
const hobbyName = (id) => byId(state.hobbies, id)?.name ?? "";

function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));
}

function avatarHtml(u, size = "") {
    if (u?.photoUrl) {
        return `<span class="avatar avatar-photo ${size}" style="--avatar-bg:${colorFor(u.id)}" aria-hidden="true"><img src="${escapeHtml(u.photoUrl)}" alt="" loading="lazy"></span>`;
    }
    return `<span class="avatar ${size}" style="--avatar-bg:${colorFor(u?.id ?? "")}" aria-hidden="true">${escapeHtml(initials(u ?? {}))}</span>`;
}

function formatTime(iso) {
    return new Date(iso).toLocaleString([], {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
}

function formatDate(iso) {
    return new Date(iso).toLocaleDateString([], {month: "short", day: "numeric", year: "numeric"});
}

// "in 2 days", "in 5 hours", "3 days ago"
function relTime(iso) {
    const diff = new Date(iso).getTime() - Date.now();
    const abs = Math.abs(diff);
    const rtf = new Intl.RelativeTimeFormat([], {numeric: "auto"});
    if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), "minute");
    if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), "hour");
    return rtf.format(Math.round(diff / 86_400_000), "day");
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

function demoBlocked() {
    if (!isDemo()) return false;
    notify("This demo is read-only. Log in or sign up to do that.");
    return true;
}

/* ---------- API ---------- */
async function api(path, {method = "GET", body, raw} = {}) {
    // The read-only demo asks the server to answer as the sample user Alex.
    const url = isDemo() && method === "GET" && path !== "/api/catalog" ? `${path}${path.includes("?") ? "&" : "?"}demo=1` : path;
    const send = () => fetch(url, {
        method,
        credentials: "same-origin",
        headers: raw ? {"Content-Type": raw.type} : body ? {"Content-Type": "application/json"} : {},
        body: raw ?? (body ? JSON.stringify(body) : undefined),
    });
    let res = await send();
    // The access token may have just expired: let the Identity client refresh it, then retry once.
    if (res.status === 401 && Identity && !isDemo()) {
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
    toast = bootstrap.Toast.getOrCreateInstance($("#appToast"), {delay: 3600});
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
            if (result?.type === "confirmation") {
                sessionStorage.setItem("dz-flash", "Email confirmed. You're logged in.");
                return enterAsMember({login: true});
            }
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

async function loadCatalog() {
    if (state.hobbies.length) return;
    const catalog = await api("/api/catalog");
    state.categories = catalog.categories;
    state.hobbies = catalog.hobbies;
}

function applyMe(meData) {
    state.email = meData.email;
    state.me = meData.user;
    state.complete = meData.complete;
    state.hiGems = meData.hiGems;
}

// `login: true` right after the person logs in, so the server records the log-in
// in the customer_account table. Every /api/me call also saves their details there.
async function enterAsMember({login = false} = {}) {
    state.demo = false;
    try {
        if (login) await api("/api/session", {method: "POST"}).catch((err) => console.warn("Couldn't record log-in", err));
        const [meData] = await Promise.all([api("/api/me"), loadCatalog()]);
        state.email = meData.email;
        if (!meData.joined) return openProfileForm("join", meData);
        applyMe(meData);
        if (!meData.complete) return openProfileForm("complete", meData);
        await startApp();
    } catch (err) {
        console.error(err);
        showScreen("auth");
        showAuthPane("main");
        showAlert($("#authAlert"), err.status === 401
            ? "Your session has expired. Please log in again."
            : err.status === 503
                ? err.message
                : "We couldn't load your profile. Please try again in a moment.");
    }
}

async function startDemo() {
    const btn = $("#startDemo");
    btn.disabled = true;
    state.demo = true;
    try {
        const [meData] = await Promise.all([api("/api/me"), loadCatalog()]);
        applyMe(meData);
        await startApp();
    } catch (err) {
        console.error(err);
        state.demo = false;
        showAlert($("#authAlert"), "The demo data couldn't be loaded. Please try again.");
    } finally {
        btn.disabled = false;
    }
}

async function startApp() {
    state.view = "discover";
    state.activeConv = null;
    state.chatOpen = false;
    state.messages = {};
    state.matchQuery = null;

    $("#demoBanner").hidden = !isDemo();
    $("#dangerZone").hidden = isDemo();
    $("#modeNote").textContent = isDemo() ? "Read-only demo of the sample data" : "Your changes are saved to the database";
    $("#logoutItem").innerHTML = isDemo()
        ? '<i class="bi bi-box-arrow-in-right me-2"></i>Log in or sign up'
        : '<i class="bi bi-box-arrow-right me-2"></i>Log out';

    showScreen("app");
    // The demo banner takes vertical space; the phone chat layout subtracts it.
    $("#appShell").style.setProperty("--banner-h", `${$("#demoBanner").offsetHeight}px`);
    resetSearchForm();
    showView("discover", {scroll: false});

    await Promise.all([runSearch({quiet: true}), refreshInvites(), refreshConversations(), refreshNotifications()]);
    render();

    clearInterval(pollTimer);
    pollTimer = setInterval(pollBackground, 20_000);

    const flash = sessionStorage.getItem("dz-flash");
    if (flash) {
        sessionStorage.removeItem("dz-flash");
        notify(flash);
    }
}

function stopTimers() {
    clearInterval(pollTimer);
    clearInterval(chatTimer);
    pollTimer = chatTimer = null;
}

async function pollBackground() {
    if ($("#appShell").hidden || document.hidden) return;
    await Promise.all([refreshInvites(), refreshNotifications(), refreshConversations()]).catch(() => null);
    renderBadges();
    if (state.view === "requests") renderRequests();
    if (state.view === "messages") renderConversationList();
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
        case 401:
            return "That email and password don't match. Try again.";
        case 403:
            return "Sign-ups are closed right now. Ask the site owner for an invite.";
        case 422:
            return msg || "Check your email and password and try again.";
        case 429:
            return "Too many attempts. Please wait a few minutes and try again.";
        default:
            return msg || fallback;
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
        await enterAsMember({login: true});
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
        const user = await id.signup(email, password, {full_name: $("#signupName").value.trim()});
        form.reset();
        form.classList.remove("was-validated");
        if (user.emailVerified || user.confirmedAt) {
            // Auto-confirmed: the account is ready, so start a session right away.
            await id.login(email, password);
            await enterAsMember({login: true});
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
        await Identity.updateUser({password: $("#resetPassword").value});
        sessionStorage.setItem("dz-flash", "Password updated.");
        await enterAsMember({login: true});
    } catch (err) {
        showAlert($("#resetAlert"), authErrorMessage(err, "We couldn't update your password."));
    } finally {
        setBusy(form, false);
    }
}

async function logout() {
    if (!isDemo()) {
        try {
            await Identity?.logout();
        } catch (err) {
            console.warn(err);
        }
    }
    stopTimers();
    for (const id of ["#personModal", "#hiGemModal", "#confirmModal", "#deleteAccountModal"]) bootstrap.Modal.getInstance($(id))?.hide();
    bootstrap.Offcanvas.getInstance($("#notificationsPanel"))?.hide();
    state.me = null;
    state.demo = false;
    showScreen("auth");
    showAuthPane("main");
    bootstrap.Tab.getOrCreateInstance($("#tab-login")).show();
}

/* ---------- Profile form: build / finish / edit ---------- */
function suggestUsername(meData) {
    const base = (meData.name || meData.email.split("@")[0]).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    return (base || "dazwmer").slice(0, 24);
}

function openProfileForm(mode, meData = {}) {
    state.profileMode = mode;
    state.pendingPhoto = null;
    const form = $("#onboardForm");
    form.classList.remove("was-validated");
    hideAlert($("#onboardAlert"));
    $("#obHobbiesError").classList.add("d-none");
    $("#obSlotsError").classList.add("d-none");

    const u = mode === "join" ? null : (meData.user ?? state.me);
    const copy = {
        join: ["Step 2 of 2", "Build your profile", "Save my profile"],
        complete: ["One more step", "Finish your profile", "Save and find matches"],
        edit: ["My profile", "Edit your profile", "Save changes"],
    }[mode];
    $("#onboardEyebrow").textContent = copy[0];
    $("#onboardTitle").textContent = copy[1];
    $("#onboardSubmitLabel").textContent = copy[2];
    $("#onboardIntro").innerHTML = mode === "complete"
        ? `Matching now uses your address, phone and morning / afternoon / night slots. Fill in what's missing to keep matching. Signed in as <strong class="onboard-email"></strong>.`
        : mode === "edit"
            ? `Update your details, hobbies and free times. Signed in as <strong class="onboard-email"></strong>.`
            : `Signed in as <strong class="onboard-email"></strong>. Tell us about you, what you love doing and when you're free. Then we'll show you people nearby who match.`;
    $(".onboard-email").textContent = meData.email ?? state.email;
    $("#onboardCancel").classList.toggle("d-none", mode !== "edit");
    $("#onboardLogout").classList.toggle("d-none", mode === "edit");

    const [first = "", ...rest] = (meData.name || "").trim().split(/\s+/);
    $("#obFirst").value = u?.first ?? first;
    $("#obLast").value = u?.last ?? rest.join(" ");
    $("#obUsername").value = u?.username ?? suggestUsername(meData);
    $("#obUsername").disabled = mode !== "join";
    $("#obUsernameHelp").textContent = mode === "join" ? "Letters, numbers and underscores." : "Usernames can't be changed.";
    $("#obEmail").value = meData.email ?? state.email;
    $("#obPhone").value = u?.phone ?? "";
    $("#obStreet").value = u?.streetAddress ?? "";
    $("#obCity").value = u?.city ?? "";
    $("#obState").value = u?.state ?? "";
    $("#obZip").value = u?.zip ?? "";
    $("#obBio").value = u?.bio ?? "";
    $("#obBioCount").textContent = `${$("#obBio").value.length} / 280`;
    renderPhotoPreview(u);

    const mine = new Set(u?.hobbies ?? []);
    $("#obHobbies").innerHTML = state.hobbies.map((h) => `
        <input type="checkbox" class="btn-check" id="ob-h-${h.id}" value="${h.id}" autocomplete="off" ${mine.has(h.id) ? "checked" : ""}>
        <label class="btn chip" for="ob-h-${h.id}">${gemSvg(catStyle(byId(state.categories, h.cat)))}${escapeHtml(h.name)}</label>`).join("");
    $("#obSlots").innerHTML = slotGrid("ob", new Set(u?.slots ?? []));
    renderSlotLegends();
    showScreen("onboarding");
}

function renderPhotoPreview(u) {
    const el = $("#obPhotoPreview");
    let url = u?.photoUrl ?? null;
    if (state.pendingPhoto instanceof Blob) url = URL.createObjectURL(state.pendingPhoto);
    if (state.pendingPhoto === "remove") url = null;
    const who = {id: u?.id ?? "new", first: $("#obFirst").value || "?", last: $("#obLast").value};
    el.className = `avatar avatar-lg ${url ? "avatar-photo" : ""}`;
    el.style.setProperty("--avatar-bg", colorFor(who.id));
    el.innerHTML = url ? `<img src="${escapeHtml(url)}" alt="">` : escapeHtml(initials(who));
    $("#obPhotoRemove").classList.toggle("d-none", !url);
}

// Shrinks the photo in the browser (max 640px, JPEG) so uploads stay small.
async function resizeImage(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that image."))), "image/jpeg", 0.85));
}

async function handlePhotoPick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
        state.pendingPhoto = await resizeImage(file);
        if (state.pendingPhoto.size > 2_000_000) throw new Error("That photo is too large. Try a smaller one.");
        renderPhotoPreview(state.profileMode === "join" ? null : state.me);
    } catch (err) {
        state.pendingPhoto = null;
        showAlert($("#onboardAlert"), err.message || "Couldn't read that image. Try a JPEG or PNG.");
    }
}

async function handleProfileSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    hideAlert($("#onboardAlert"));
    const hobbies = $$("#obHobbies .btn-check:checked").map((b) => b.value);
    const slots = readSlots("ob");
    const valid = requireValid(form);
    $("#obHobbiesError").classList.toggle("d-none", hobbies.length > 0);
    $("#obSlotsError").classList.toggle("d-none", slots.length > 0);
    if (!valid || !hobbies.length || !slots.length) {
        (form.querySelector(":invalid") ?? (!hobbies.length ? $("#obHobbies") : $("#obSlots"))).scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
        form.querySelector(":invalid")?.focus({preventScroll: true});
        return;
    }
    setBusy(form, true);
    const mode = state.profileMode;
    try {
        const body = {
            firstName: $("#obFirst").value,
            lastName: $("#obLast").value,
            username: $("#obUsername").value,
            phone: $("#obPhone").value,
            streetAddress: $("#obStreet").value,
            city: $("#obCity").value,
            state: $("#obState").value.toUpperCase(),
            zipCode: $("#obZip").value,
            bio: $("#obBio").value,
            hobbies,
            slots,
        };
        let meData = await api("/api/me", {method: mode === "join" ? "POST" : "PUT", body});
        if (state.pendingPhoto instanceof Blob) {
            try {
                await api("/api/me/photo", {method: "POST", raw: state.pendingPhoto});
            } catch (err) {
                sessionStorage.setItem("dz-flash", `Profile saved, but the photo didn't upload: ${err.message}`);
            }
        } else if (state.pendingPhoto === "remove") {
            await api("/api/me/photo", {method: "DELETE"}).catch(() => null);
        }
        if (state.pendingPhoto) meData = await api("/api/me");
        state.pendingPhoto = null;
        applyMe(meData);
        if (!sessionStorage.getItem("dz-flash")) {
            sessionStorage.setItem("dz-flash", mode === "edit" ? "Profile saved." : "Your profile is saved. Here are your matches!");
        }
        if (mode === "edit") {
            showScreen("app");
            const flash = sessionStorage.getItem("dz-flash");
            sessionStorage.removeItem("dz-flash");
            notify(flash);
            await runSearch({quiet: true, reset: true});
            showView("profile");
        } else {
            await startApp();
            showView("people");
        }
    } catch (err) {
        showAlert($("#onboardAlert"), err.message);
        $("#onboardAlert").scrollIntoView({behavior: "smooth", block: "center"});
    } finally {
        setBusy(form, false);
    }
}

function editProfile() {
    if (demoBlocked()) return;
    bootstrap.Modal.getInstance($("#personModal"))?.hide();
    openProfileForm("edit", {email: state.email, user: state.me});
}

/* ---------- Navigation ---------- */
function showView(name, {scroll = true} = {}) {
    state.view = name;
    $$(".view").forEach((v) => v.classList.toggle("d-none", v.id !== `view-${name}`));
    $$(".app-navbar .nav-link[data-view], .bottom-tabs .tab").forEach((link) => {
        const isActive = link.dataset.view === name;
        link.classList.toggle("active", isActive);
        if (isActive) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    clearInterval(chatTimer);
    chatTimer = null;
    if (name === "messages") {
        chatTimer = setInterval(pollChat, 4000);
        refreshConversations().then(renderMessages).catch(() => null);
    }
    if (name === "requests") refreshInvites().then(renderRequests).catch(() => null);
    render();
    if (scroll) window.scrollTo({top: 0, behavior: "smooth"});
}

/* ---------- Data loading ---------- */
async function refreshMe() {
    applyMe(await api("/api/me"));
}

async function refreshInvites() {
    const data = await api("/api/invites");
    state.invites = {incoming: data.incoming, outgoing: data.outgoing};
    state.hiGems = data.hiGems;
}

async function refreshConversations() {
    const data = await api("/api/conversations");
    state.conversations = data.conversations;
}

async function refreshNotifications() {
    const data = await api("/api/notifications");
    state.notifications = data.notifications;
}

/* ---------- Search (runs in the database) ---------- */
function resetSearchForm() {
    $("#qHobby").innerHTML = `<option value="">Any of my hobbies</option>` + state.categories.map((c) => `
        <optgroup label="${escapeHtml(c.name)}">${state.hobbies.filter((h) => h.cat === c.id)
        .map((h) => `<option value="${h.id}">${escapeHtml(h.name)}</option>`).join("")}</optgroup>`).join("");
    $("#qDay").innerHTML = `<option value="">When I'm free</option>` + DAYS.map((d) => `<option value="${d}">${DAY_LONG[d]}</option>`).join("");
    $("#qSlot").innerHTML = `<option value="">Any time</option>` + SLOTS.map((s) => `<option value="${s}">${SLOT_NAME[s]} · ${SLOT_TIME_SHORT[s]}</option>`).join("");
    $("#qHobby").value = "";
    $("#qDay").value = "";
    $("#qSlot").value = "";
    $("#qArea").value = "nearby";
    $("#qZip").value = (state.me?.zip ?? "").slice(0, 5);
    $("#qZip").classList.remove("is-invalid");
}

function searchParams() {
    const p = new URLSearchParams();
    const zip = $("#qZip").value.trim();
    if (zip) p.set("zip", zip);
    p.set("area", $("#qArea").value);
    for (const [key, el] of [["hobby", "#qHobby"], ["day", "#qDay"], ["slot", "#qSlot"]]) if ($(el).value) p.set(key, $(el).value);
    return p;
}

const isDefaultSearch = () => !$("#qHobby").value && !$("#qDay").value && !$("#qSlot").value
    && $("#qArea").value === "nearby" && $("#qZip").value.trim() === (state.me?.zip ?? "").slice(0, 5);

async function runSearch({quiet = false, reset = false} = {}) {
    if (reset) resetSearchForm();
    const form = $("#searchForm");
    const zip = $("#qZip");
    zip.classList.toggle("is-invalid", !zip.checkValidity());
    if (!quiet && !zip.checkValidity()) return zip.focus();
    state.matchesLoading = true;
    state.matchesError = "";
    if (state.view === "people") renderPeople();
    if (!quiet) setBusy(form, true);
    try {
        const data = await api(`/api/matches?${searchParams()}`);
        state.matches = data.matches;
        state.matchQuery = data.query;
        if (isDefaultSearch()) state.defaultMatchCount = data.matches.length;
    } catch (err) {
        state.matches = [];
        state.matchesError = err.message;
    } finally {
        state.matchesLoading = false;
        if (!quiet) setBusy(form, false);
    }
    renderStats();
    if (state.view === "people") renderPeople();
}

function describeQuery(q, count) {
    if (!q) return "";
    const who = `${count} ${count === 1 ? "match" : "matches"}`;
    const hobby = q.hobby ? `who like ${hobbyName(q.hobby)}` : "who share one of your hobbies";
    const area = q.area === "exact" ? `in ZIP ${q.zip}` : `near ${q.zip.slice(0, 3)}xx`;
    let when;
    if (q.day && q.slot) when = `free ${DAY_LONG[q.day]} ${SLOT_NAME[q.slot].toLowerCase()}`;
    else if (q.day) when = `free on ${DAY_LONG[q.day]}`;
    else if (q.slot) when = `free in one of your ${SLOT_NAME[q.slot].toLowerCase()} slots`;
    else when = "free when you are";
    return `${who} ${area} ${hobby}, ${when}.`;
}

/* ---------- Discover ---------- */
function renderStats() {
    if (!state.me) return;
    $("#statSaved").textContent = state.me.hobbies.length;
    $("#statFree").textContent = state.me.slots.length;
    $("#statMatches").textContent = state.defaultMatchCount;
}

function renderCategories() {
    const chips = [{id: "all", name: "All"}, ...state.categories];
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
        const saved = state.me.hobbies.includes(h.id);
        const fans = Math.max(0, h.fans - (saved ? 1 : 0));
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
                        <small class="text-body-secondary"><i class="bi bi-people me-1"></i>${fans} other ${fans === 1 ? "person" : "people"}</small>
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

// Add (POST) or delete (DELETE) one row in user_hobby.
async function toggleHobby(id, button) {
    if (demoBlocked()) return;
    const h = byId(state.hobbies, id);
    const removing = state.me.hobbies.includes(id);
    if (button) button.disabled = true;
    try {
        applyMe(await api(`/api/me/hobbies/${id}`, {method: removing ? "DELETE" : "POST"}));
        h.fans += removing ? -1 : 1;
        notify(removing ? `Removed ${h.name} from your hobbies.` : `Saved ${h.name}! We'll find people nearby who love it too.`);
        render();
        runSearch({quiet: true, reset: true});
    } catch (err) {
        notify(err.message);
        if (button) button.disabled = false;
    }
}

/* ---------- People: matches ---------- */
function hiGemMeterHtml() {
    const g = state.hiGems;
    const gems = Array.from({length: g.limit}, (_, i) =>
        `<svg class="hi-gem-pip ${i < g.remaining ? "on" : ""}" aria-hidden="true"><use href="#gem-brilliant"/></svg>`).join("");
    const resets = g.resetsAt ? new Date(g.resetsAt).toLocaleDateString([], {
        month: "short",
        day: "numeric",
        timeZone: "UTC"
    }) : "";
    return `<div class="d-flex align-items-center gap-2" title="New Hi Gems arrive on ${resets}">
        <span class="hi-gem-pips">${gems}</span>
        <span class="small fw-semibold"><span class="text-primary">${g.remaining} of ${g.limit}</span> Hi Gems left${resets ? ` · new on ${resets}` : ""}</span>
    </div>`;
}

function inviteButtons(m, size = "btn-sm") {
    const rel = m.relationship ?? {state: "none"};
    if (rel.state === "friends") {
        return `<button class="btn ${size} btn-primary" data-message="${rel.conversationId}"><i class="bi bi-chat-dots me-1"></i>Message</button>`;
    }
    if (rel.state === "received") {
        return `<button class="btn ${size} btn-gold" data-view="requests"><i class="bi bi-envelope-heart me-1"></i>${rel.type === "hi_gem" ? "Reply to their Hi Gem" : "Answer their request"}</button>`;
    }
    if (rel.state === "sent") {
        return rel.type === "hi_gem"
            ? `<span class="badge rounded-pill badge-gem py-2 px-3"><svg class="gem-mini" aria-hidden="true"><use href="#gem-brilliant"/></svg>Hi Gem sent · expires ${relTime(rel.expiresAt)}</span>`
            : `<span class="badge rounded-pill badge-cat py-2 px-3"><i class="bi bi-hourglass-split me-1"></i>Request sent</span>`;
    }
    const noGems = state.hiGems.remaining <= 0;
    const gemTitle = m.relationship?.hiGemSent ? "You've already sent them a Hi Gem" : noGems ? "No Hi Gems left this month" : "Send a Hi Gem";
    return `
        <button class="btn ${size} btn-primary" data-add-friend="${m.id}"><i class="bi bi-person-plus me-1"></i>Friend request</button>
        <button class="btn ${size} btn-gold" data-hi-gem="${m.id}" ${m.relationship?.hiGemSent || noGems ? "disabled" : ""} title="${gemTitle}">
            <svg class="gem-mini" style="color:var(--dz-emerald)" aria-hidden="true"><use href="#gem-brilliant"/></svg>Hi Gem
        </button>`;
}

function slotChips(keys, limit = 6) {
    const sorted = keys.slice().sort(slotSort);
    const shown = sorted.slice(0, limit);
    return shown.map((k) => {
        const [, s] = k.split(":");
        return `<span class="slot-chip slot-chip-${s}"><i class="bi ${SLOT_ICON[s]}"></i>${escapeHtml(slotLabel(k))}</span>`;
    }).join("") + (sorted.length > limit ? `<span class="slot-chip">+${sorted.length - limit} more</span>` : "");
}

function renderPeople() {
    $$("[data-hi-gem-meter]").forEach((el) => {
        el.innerHTML = hiGemMeterHtml();
    });
    $("#searchSummary").textContent = state.matchesLoading ? "Searching the database…" : state.matchesError ? "" : describeQuery(state.matchQuery, state.matches.length);

    if (state.matchesLoading && !state.matches.length) {
        $("#peopleGrid").innerHTML = `<div class="col-12 text-center py-5"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Searching…</span></div></div>`;
        return;
    }
    if (state.matchesError) {
        $("#peopleGrid").innerHTML = `<div class="col-12"><div class="alert alert-warning mb-0">${escapeHtml(state.matchesError)}</div></div>`;
        return;
    }
    if (!state.matches.length) {
        $("#peopleGrid").innerHTML = `<div class="col-12 text-center py-5 text-body-secondary">
            <i class="bi bi-calendar-x display-6 d-block mb-2"></i>
            No one matches that search yet. Try "Nearby" instead of "Same ZIP only", another day, or add more free slots on <a href="#" data-view="availability">My week</a>.</div>`;
        return;
    }

    $("#peopleGrid").innerHTML = state.matches.map((m, i) => `
        <div class="col-md-6 col-xl-4">
            <div class="card person-card h-100" style="animation-delay:${i * 50}ms">
                <div class="card-body d-flex flex-column">
                    <div class="d-flex align-items-center gap-3 mb-3">
                        ${avatarHtml(m)}
                        <div class="flex-grow-1 min-w-0">
                            <h3 class="h6 fw-bold mb-0 text-truncate">
                                <a href="#" class="stretched-link text-reset text-decoration-none" data-person="${m.id}">${escapeHtml(fullName(m))}</a>
                                ${m.relationship?.state === "friends" ? '<i class="bi bi-patch-check-fill text-primary ms-1" title="Friend"></i>' : ""}
                            </h3>
                            <small class="text-body-secondary d-block text-truncate">@${escapeHtml(m.username)}</small>
                        </div>
                        <span class="badge rounded-pill ${m.sameZip ? "text-bg-primary" : "badge-cat"}"><i class="bi bi-geo-alt-fill me-1"></i>${m.sameZip ? "Same ZIP" : "Nearby"}</span>
                    </div>
                    <div class="small fw-bold text-uppercase text-body-secondary mb-1 match-label">Shared hobbies</div>
                    <div class="d-flex flex-wrap gap-1 mb-3">
                        ${m.hobbies.map((hid) => {
        const name = hobbyName(hid);
        return name ? `<span class="badge rounded-pill ${m.sharedHobbies.includes(hid) ? "text-bg-primary" : "badge-cat"}">${escapeHtml(name)}</span>` : "";
    }).join("")}
                    </div>
                    <div class="small fw-bold text-uppercase text-body-secondary mb-1 match-label">Free at the same time</div>
                    <div class="d-flex flex-wrap gap-1 mb-3 flex-grow-1 align-content-start">${slotChips(m.sharedSlots)}</div>
                    <div class="d-flex flex-wrap gap-2 position-relative" style="z-index:2">${inviteButtons(m)}</div>
                </div>
            </div>
        </div>`).join("");
}

function openPerson(id) {
    const m = byId(state.matches, id);
    if (!m) return;
    $("#personModalBody").innerHTML = `
        <div class="mb-3">${avatarHtml(m, "avatar-lg")}</div>
        <h2 class="h4 fw-bold mb-0" id="personModalTitle">${escapeHtml(fullName(m))}</h2>
        <p class="text-body-secondary mb-2">@${escapeHtml(m.username)}</p>
        <span class="badge rounded-pill ${m.sameZip ? "text-bg-primary" : "badge-cat"} mb-3"><i class="bi bi-geo-alt-fill me-1"></i>${m.sameZip ? "Same ZIP as you" : "Lives nearby"}</span>
        <p>${escapeHtml(m.bio || "No bio yet.")}</p>
        <div class="row g-2 text-start my-3">
            <div class="col-6"><div class="stat-tile text-center"><div class="stat-num">${m.sharedHobbies.length}</div><div class="stat-label">Shared hobbies</div></div></div>
            <div class="col-6"><div class="stat-tile text-center"><div class="stat-num">${m.sharedSlots.length}</div><div class="stat-label">Shared slots</div></div></div>
        </div>
        <p class="small text-body-secondary mb-2">You both like ${m.sharedHobbies.map(hobbyName).map(escapeHtml).join(", ")}.</p>
        <div class="d-flex flex-wrap gap-1 justify-content-center mb-4">${slotChips(m.sharedSlots, 21)}</div>
        <div class="d-flex flex-wrap gap-2 justify-content-center">${inviteButtons(m, "")}</div>`;
    bootstrap.Modal.getOrCreateInstance($("#personModal")).show();
}

async function afterInviteChange(personId) {
    await Promise.all([runSearch({quiet: true}), refreshInvites()]).catch(() => null);
    renderBadges();
    render();
    if (personId && $("#personModal").classList.contains("show")) openPerson(personId);
}

async function addFriend(id, button) {
    if (demoBlocked()) return;
    if (button) button.disabled = true;
    try {
        const created = await api("/api/friend-requests", {method: "POST", body: {recipientId: id}});
        notify(`Friend request sent to ${created.to}. You can delete it after 3 days if there's no answer.`);
    } catch (err) {
        notify(err.message);
    }
    await afterInviteChange(id);
}

function openHiGem(id) {
    if (demoBlocked()) return;
    const m = byId(state.matches, id);
    if (!m) return;
    state.hiGemTarget = id;
    bootstrap.Modal.getInstance($("#personModal"))?.hide();
    hideAlert($("#hiGemAlert"));
    $("#hiGemTo").innerHTML = `To <strong>${escapeHtml(fullName(m))}</strong>, who also likes ${m.sharedHobbies.map(hobbyName).map(escapeHtml).join(" and ")}.`;
    const firstSlot = m.sharedSlots.slice().sort(slotSort)[0];
    $("#hiGemText").value = `Hi ${m.first}! 💎 We both like ${hobbyName(m.sharedHobbies[0])}. Want to meet up ${firstSlot ? `some ${DAY_LONG[firstSlot.split(":")[0]]} ${SLOT_NAME[firstSlot.split(":")[1]].toLowerCase()}` : "sometime"}?`.slice(0, 200);
    $("#hiGemCount").textContent = `${$("#hiGemText").value.length} / 200`;
    $("#hiGemLeft").innerHTML = `<span class="text-primary">${state.hiGems.remaining} of ${state.hiGems.limit}</span> left this month`;
    bootstrap.Modal.getOrCreateInstance($("#hiGemModal")).show();
}

async function sendHiGem(e) {
    e.preventDefault();
    const form = e.currentTarget;
    hideAlert($("#hiGemAlert"));
    setBusy(form, true);
    try {
        const created = await api("/api/hi-gems", {
            method: "POST",
            body: {recipientId: state.hiGemTarget, message: $("#hiGemText").value || HI_GEM_DEFAULT}
        });
        state.hiGems = created.hiGems;
        bootstrap.Modal.getInstance($("#hiGemModal")).hide();
        notify(`Hi Gem sent to ${created.to}! ${created.hiGems.remaining} left this month.`);
        await afterInviteChange();
    } catch (err) {
        showAlert($("#hiGemAlert"), err.message);
    } finally {
        setBusy(form, false);
    }
}

/* ---------- Requests ---------- */
function renderBadges() {
    const n = state.invites.incoming.length;
    $$("[data-request-count]").forEach((el) => {
        el.textContent = n;
        el.classList.toggle("d-none", n === 0);
    });
}

function personLine(p) {
    return p ? `<span class="fw-bold">${escapeHtml(fullName(p))}</span> <span class="text-body-secondary small">@${escapeHtml(p.username)}</span>` : `<span class="fw-bold text-body-secondary">Former member</span>`;
}

const STATUS_BADGE = {
    pending: ["badge-cat", "Waiting"],
    accepted: ["text-bg-primary", "Friends now"],
    declined: ["badge-declined", "Declined"],
    expired: ["badge-expired", "Expired"],
};

function renderRequests() {
    $$("[data-hi-gem-meter]").forEach((el) => {
        el.innerHTML = hiGemMeterHtml();
    });
    const gems = state.invites.incoming.filter((r) => r.type === "hi_gem");
    const reqs = state.invites.incoming.filter((r) => r.type === "friend");

    $("#incomingGems").innerHTML = gems.length ? gems.map((r) => `
        <div class="card border-0 shadow-sm gem-invite">
            <div class="card-body">
                <div class="d-flex align-items-center gap-3 mb-3">
                    ${avatarHtml(r.person)}
                    <div class="flex-grow-1 min-w-0">${personLine(r.person)}<div class="small text-body-secondary">sent you a Hi Gem ${relTime(r.createdAt)}</div></div>
                    <span class="badge rounded-pill badge-gem flex-shrink-0"><i class="bi bi-hourglass-split me-1"></i>Expires ${relTime(r.expiresAt)}</span>
                </div>
                <blockquote class="gem-quote mb-3">${escapeHtml(r.message)}</blockquote>
                <form class="reply-form" data-reply-form="${r.id}" novalidate>
                    <label class="visually-hidden" for="reply-${r.id}">Reply to ${escapeHtml(r.person?.first ?? "")}</label>
                    <div class="input-group">
                        <input class="form-control" id="reply-${r.id}" maxlength="1000" required placeholder="Write a reply…">
                        <button class="btn btn-primary" type="submit"><span class="spinner-border spinner-border-sm me-1 d-none" aria-hidden="true"></span>Reply</button>
                    </div>
                    <div class="form-text">Replying makes you friends and starts your chat.</div>
                </form>
            </div>
        </div>`).join("") : `<div class="empty-card">No Hi Gems waiting. When someone sends you one, you have 7 days to reply.</div>`;

    $("#incomingRequests").innerHTML = reqs.length ? reqs.map((r) => `
        <div class="card border-0 shadow-sm">
            <div class="card-body d-flex flex-column flex-sm-row gap-3 align-items-sm-center">
                <div class="d-flex align-items-center gap-3 flex-grow-1 min-w-0">
                    ${avatarHtml(r.person)}
                    <div class="min-w-0">${personLine(r.person)}<div class="small text-body-secondary">wants to be friends · ${relTime(r.createdAt)}</div></div>
                </div>
                <div class="d-flex gap-2 flex-shrink-0">
                    <button class="btn btn-primary btn-sm flex-fill" data-accept="${r.id}"><i class="bi bi-check-lg me-1"></i>Accept</button>
                    <button class="btn btn-outline-secondary btn-sm flex-fill" data-decline="${r.id}">Decline</button>
                </div>
            </div>
        </div>`).join("") : `<div class="empty-card">No friend requests right now.</div>`;

    const now = Date.now();
    $("#sentList").innerHTML = state.invites.outgoing.length ? state.invites.outgoing.map((r) => {
        const [cls, label] = STATUS_BADGE[r.status] ?? ["badge-cat", r.status];
        let action = "";
        if (r.type === "friend" && r.status === "pending") {
            const ready = new Date(r.canDeleteAt).getTime() <= now;
            action = ready
                ? `<button class="btn btn-outline-danger btn-sm" data-delete-request="${r.id}"><i class="bi bi-trash3 me-1"></i>Delete</button>`
                : `<button class="btn btn-outline-secondary btn-sm" disabled title="Friend requests can be deleted 3 days after sending">Can delete ${relTime(r.canDeleteAt)}</button>`;
        } else if (r.type === "hi_gem" && r.status === "pending") {
            action = `<small class="text-body-secondary text-nowrap">Expires ${relTime(r.expiresAt)}</small>`;
        }
        return `
        <li class="list-group-item py-3">
            <div class="d-flex align-items-center gap-3">
                ${avatarHtml(r.person ?? {id: r.id, first: "?"}, "avatar-sm")}
                <div class="flex-grow-1 min-w-0">
                    <div class="text-truncate">${personLine(r.person)}</div>
                    <div class="small text-body-secondary">
                        ${r.type === "hi_gem" ? '<svg class="gem-mini" style="color:var(--dz-emerald)" aria-hidden="true"><use href="#gem-brilliant"/></svg>Hi Gem' : '<i class="bi bi-person-plus me-1"></i>Friend request'} · ${formatDate(r.createdAt)}
                    </div>
                </div>
                <span class="badge rounded-pill ${cls}">${label}</span>
            </div>
            ${action ? `<div class="d-flex justify-content-end mt-2">${action}</div>` : ""}
        </li>`;
    }).join("") : `<li class="list-group-item text-center text-body-secondary py-4">You haven't sent any invites yet. <a href="#" data-view="people">Find people</a></li>`;
}

async function respondRequest(id, accept, button) {
    if (demoBlocked()) return;
    if (button) button.disabled = true;
    try {
        const res = await api(`/api/friend-requests/${id}/${accept ? "accept" : "decline"}`, {method: "POST"});
        notify(accept ? "You're friends now! Your chat is ready." : "Request declined.");
        await afterInviteChange();
        if (accept) {
            await refreshConversations();
            openConversation(res.conversationId);
        }
    } catch (err) {
        notify(err.message);
        if (button) button.disabled = false;
    }
}

async function replyHiGem(form) {
    if (demoBlocked()) return;
    const id = form.dataset.replyForm;
    const input = form.querySelector("input");
    if (!requireValid(form)) return;
    setBusy(form, true);
    try {
        const res = await api(`/api/hi-gems/${id}/reply`, {method: "POST", body: {message: input.value}});
        notify("Reply sent. You're friends now!");
        await afterInviteChange();
        await refreshConversations();
        openConversation(res.conversationId);
    } catch (err) {
        notify(err.message);
        await afterInviteChange();
    } finally {
        setBusy(form, false);
    }
}

let confirmAction = null;

function askConfirm(title, body, okLabel, action) {
    $("#confirmTitle").textContent = title;
    $("#confirmBody").textContent = body;
    $("#confirmOk").textContent = okLabel;
    confirmAction = action;
    bootstrap.Modal.getOrCreateInstance($("#confirmModal")).show();
}

function deleteRequest(id) {
    if (demoBlocked()) return;
    const r = byId(state.invites.outgoing, id);
    askConfirm("Delete this friend request?", `It has waited ${relTime(r.createdAt).replace(" ago", "")} with no answer. ${r.person?.first ?? "They"} won't be able to accept it any more.`, "Delete request", async () => {
        try {
            await api(`/api/friend-requests/${id}`, {method: "DELETE"});
            notify("Friend request deleted.");
        } catch (err) {
            notify(err.message);
        }
        await afterInviteChange();
    });
}

/* ---------- Messages ---------- */
function openConversation(id) {
    if (!id) return;
    state.activeConv = id;
    state.chatOpen = true;
    bootstrap.Modal.getInstance($("#personModal"))?.hide();
    if (state.view !== "messages") showView("messages");
    else renderMessages();
    loadMessages(id);
}

async function loadMessages(id) {
    try {
        const data = await api(`/api/conversations/${id}/messages`);
        state.messages[id] = data.messages;
    } catch (err) {
        state.messages[id] = [];
        notify(err.message);
    }
    if (state.activeConv === id) renderChat();
}

async function pollChat() {
    if (document.hidden || state.view !== "messages" || !state.activeConv) return;
    const id = state.activeConv;
    const list = state.messages[id];
    if (!list) return;
    const after = list.at(-1)?.at;
    try {
        const data = await api(`/api/conversations/${id}/messages${after ? `?after=${encodeURIComponent(after)}` : ""}`);
        const fresh = data.messages.filter((m) => !list.some((x) => x.id === m.id));
        if (fresh.length && state.activeConv === id) {
            list.push(...fresh);
            renderChat();
            await refreshConversations();
            renderConversationList();
        }
    } catch { /* try again next tick */
    }
}

function renderConversationList() {
    const convs = state.conversations;
    $("#conversationList").innerHTML = convs.length ? convs.map((c) => `
        <button type="button" class="list-group-item list-group-item-action d-flex gap-3 align-items-center ${c.id === state.activeConv ? "active" : ""}"
                data-conv="${c.id}" ${c.id === state.activeConv ? 'aria-current="true"' : ""}>
            ${avatarHtml(c.person)}
            <div class="text-start min-w-0 flex-grow-1">
                <div class="d-flex justify-content-between gap-2"><span class="fw-semibold text-truncate">${escapeHtml(fullName(c.person))}</span>
                ${c.last ? `<small class="text-body-secondary text-nowrap">${relTime(c.last.at)}</small>` : ""}</div>
                <small class="text-body-secondary d-block text-truncate">${c.last ? `${c.last.from === state.me.id ? "You: " : ""}${escapeHtml(c.last.text)}` : "Say hi!"}</small>
            </div>
            <i class="bi bi-chevron-right text-body-secondary d-md-none"></i>
        </button>`).join("") : `<div class="text-center text-body-secondary p-4">
            <i class="bi bi-chat-heart display-6 d-block mb-2"></i>
            No chats yet. Become friends first: send a friend request or a Hi Gem on <a href="#" data-view="people">Find people</a>.
        </div>`;
}

function renderChat() {
    const c = byId(state.conversations, state.activeConv);
    $("#chatForm").classList.toggle("d-none", !c);
    $("#chatText").disabled = isDemo();
    $("#chatText").placeholder = isDemo() ? "Read-only demo" : "Write a message…";
    if (!c) {
        $("#chatHeader").innerHTML = "";
        $("#chatBody").innerHTML = `<p class="text-center text-body-secondary py-5">Pick a conversation to start chatting.</p>`;
        return;
    }
    const since = c.friendsSince ? `Friends since ${formatDate(c.friendsSince)}` : "Friends";
    $("#chatHeader").innerHTML = `${avatarHtml(c.person)}<div class="min-w-0"><div class="fw-bold text-truncate">${escapeHtml(fullName(c.person))}</div><small class="text-body-secondary d-block text-truncate">${escapeHtml([since, c.context].filter(Boolean).join(" · "))}</small></div>`;

    const msgs = state.messages[c.id];
    if (!msgs) {
        $("#chatBody").innerHTML = `<div class="text-center py-5"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading…</span></div></div>`;
        return;
    }
    $("#chatBody").innerHTML = msgs.length ? msgs.map((m) => {
        const mine = m.from === state.me.id;
        const sender = mine ? state.me : c.person;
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

function renderMessages() {
    if (!state.activeConv && state.conversations.length && window.matchMedia("(min-width: 768px)").matches) {
        state.activeConv = state.conversations[0].id;
    }
    if (state.activeConv && !state.messages[state.activeConv]) loadMessages(state.activeConv);
    $("#chatCard").classList.toggle("show-chat", state.chatOpen);
    renderConversationList();
    renderChat();
}

async function sendChat(text) {
    if (demoBlocked()) return;
    const id = state.activeConv;
    try {
        const m = await api(`/api/conversations/${id}/messages`, {method: "POST", body: {text}});
        (state.messages[id] ??= []).push(m);
        renderChat();
        await refreshConversations();
        renderConversationList();
    } catch (err) {
        notify(err.message);
    }
}

/* ---------- Availability: 7 days x 3 slots ---------- */
function slotGrid(prefix, selected) {
    return DAYS.map((d) => `
        <div class="slot-day" role="group" aria-label="${DAY_LONG[d]}">
            <div class="slot-day-name">${DAY_SHORT[d]}</div>
            ${SLOTS.map((s) => {
        const key = `${d}:${s}`;
        return `
                <input type="checkbox" class="btn-check" id="${prefix}-${d}-${s}" value="${key}" ${selected.has(key) ? "checked" : ""} autocomplete="off">
                <label class="btn slot-btn slot-${s}" for="${prefix}-${d}-${s}" title="${DAY_LONG[d]} ${SLOT_NAME[s].toLowerCase()}, ${SLOT_TIME[s]}">
                    <i class="bi ${SLOT_ICON[s]}" aria-hidden="true"></i><span class="slot-name">${SLOT_NAME[s]}</span><small>${SLOT_TIME_SHORT[s]}</small>
                </label>`;
    }).join("")}
        </div>`).join("");
}

function renderSlotLegends() {
    $$("[data-slot-legend]").forEach((el) => {
        el.innerHTML = SLOTS.map((s) => `<span class="slot-legend-item slot-chip-${s}"><i class="bi ${SLOT_ICON[s]}"></i><strong>${SLOT_NAME[s]}</strong> ${SLOT_TIME[s]}</span>`).join("");
    });
}

function readSlots(prefix) {
    return $$(`[id^="${prefix}-"].btn-check`).filter((b) => b.checked && b.value.includes(":")).map((b) => b.value);
}

function renderAvailability() {
    renderSlotLegends();
    $("#slotGrid").innerHTML = slotGrid("av", new Set(state.me.slots));
}

function applyPreset(preset) {
    DAYS.forEach((d, i) => SLOTS.forEach((s) => {
        const box = $(`#av-${d}-${s}`);
        if (preset === "none") box.checked = false;
        if (preset === "weeknights" && i < 5 && s === "night") box.checked = true;
        if (preset === "weekend" && i >= 5 && s !== "night") box.checked = true;
        if (preset === "mornings" && s === "morning") box.checked = true;
    }));
}

async function saveAvailability(form) {
    if (demoBlocked()) return;
    const slots = readSlots("av");
    if (!slots.length) return notify("Pick at least one slot. Matches need a shared day and time.");
    setBusy(form, true);
    try {
        applyMe(await api("/api/me/availability", {method: "PUT", body: {slots}}));
        notify(`Saved: free ${slots.length} slot${slots.length === 1 ? "" : "s"} a week.`);
        render();
        runSearch({quiet: true, reset: true});
    } catch (err) {
        notify(`Couldn't save your week: ${err.message}`);
    } finally {
        setBusy(form, false);
    }
}

/* ---------- Profile ---------- */
function renderProfile() {
    const u = state.me;
    $("#profileAvatar").outerHTML = `<span id="profileAvatar">${avatarHtml(u, "avatar-xl")}</span>`;
    $("#profileTitle").textContent = fullName(u);
    $("#profileHandle").textContent = `@${u.username}`;
    $("#profileBio").textContent = u.bio || "No bio yet.";
    const row = (label, value) => `<dt class="col-sm-4 text-body-secondary fw-semibold">${label}</dt><dd class="col-sm-8 text-break">${escapeHtml(value || "—")}</dd>`;
    $("#profilePrivate").innerHTML =
        row("Email", state.email) + row("Phone", u.phone) +
        row("Address", [u.streetAddress, [u.city, u.state].filter(Boolean).join(", "), u.zip].filter(Boolean).join(" · "));

    $("#profileHobbies").innerHTML = u.hobbies.length
        ? u.hobbies.map((id) => byId(state.hobbies, id)).filter(Boolean).map((h) => `
            <span class="badge rounded-pill text-bg-primary fs-6 fw-semibold hobby-pill">${escapeHtml(h.name)}
                ${!isDemo() && u.hobbies.length > 1 ? `<button type="button" class="hobby-remove" data-toggle-hobby="${h.id}" aria-label="Remove ${escapeHtml(h.name)}"><i class="bi bi-x"></i></button>` : ""}
            </span>`).join("") + `<a href="#" class="btn btn-sm btn-outline-primary rounded-pill" data-view="discover"><i class="bi bi-plus-lg me-1"></i>Add</a>`
        : `<span class="text-body-secondary">No hobbies saved yet. <a href="#" data-view="discover">Browse hobbies</a></span>`;

    $("#profileSlots").innerHTML = u.slots.length
        ? `<div class="profile-week">${DAYS.map((d) => {
            const on = SLOTS.filter((s) => u.slots.includes(`${d}:${s}`));
            return `<div class="profile-day ${on.length ? "" : "off"}"><span class="fw-bold">${DAY_SHORT[d]}</span>${on.length
                ? on.map((s) => `<span class="slot-chip slot-chip-${s}"><i class="bi ${SLOT_ICON[s]}"></i>${SLOT_NAME[s]}</span>`).join("")
                : `<span class="small text-body-secondary">Busy</span>`}</div>`;
        }).join("")}</div>`
        : `<span class="text-body-secondary">No free slots yet. <a href="#" data-view="availability">Set my week</a></span>`;

    $("#profileRecord").innerHTML = isDemo()
        ? `<div class="d-flex gap-3 align-items-start">
               <i class="bi bi-database fs-4 text-primary"></i>
               <div><div class="fw-bold">Sample user (read-only demo)</div>
               <div class="small text-body-secondary">Alex is one of the fictional records from the sample data. <a href="#" data-logout>Sign up</a> to build your own profile.</div></div>
           </div>`
        : `<div class="d-flex gap-3 align-items-start">
               <i class="bi bi-database-check fs-4 text-primary"></i>
               <div class="min-w-0">
                   <div class="fw-bold">Saved in the database</div>
                   <div class="small text-body-secondary">Joined ${formatDate(u.joinedAt)} · ${state.hiGems.remaining} of ${state.hiGems.limit} Hi Gems left this month</div>
                   <div class="small text-body-secondary text-break">Record ID: <code>${escapeHtml(u.id)}</code></div>
               </div>
           </div>`;
}

async function deleteAccount(e) {
    e.preventDefault();
    const form = e.currentTarget;
    hideAlert($("#deleteAlert"));
    if ($("#deleteConfirmText").value !== "DELETE") return;
    setBusy(form, true);
    try {
        await api("/api/me", {method: "DELETE", body: {confirm: "DELETE"}});
        bootstrap.Modal.getInstance($("#deleteAccountModal")).hide();
        stopTimers();
        state.me = null;
        notify("Your account and its records were deleted from the database.");
        // The login itself still exists, so this shows the "build your profile" form again.
        await enterAsMember();
    } catch (err) {
        showAlert($("#deleteAlert"), err.message);
    } finally {
        setBusy(form, false);
        form.querySelector("[type=submit]").disabled = true;
        form.reset();
    }
}

/* ---------- Notifications ---------- */
const NOTIF_ICON = {
    welcome: "bi-stars", friend_request: "bi-person-plus", friend_accepted: "bi-person-check",
    hi_gem: "bi-gem", hi_gem_reply: "bi-chat-heart",
};

function renderNotifications() {
    const list = state.notifications;
    const unread = list.filter((n) => !n.read).length;
    const badge = $("#notifBadge");
    badge.textContent = unread;
    badge.classList.toggle("d-none", unread === 0);

    $("#notificationList").innerHTML = list.length ? list.map((n) => `
        <div class="list-group-item py-3 ${n.read ? "" : "notif-unread"}">
            <div class="d-flex gap-3">
                <i class="bi ${NOTIF_ICON[n.type] ?? "bi-bell"} fs-4 text-primary"></i>
                <div>
                    <div>${escapeHtml(n.text)}</div>
                    <small class="text-body-secondary">${formatTime(n.at)}</small>
                </div>
            </div>
        </div>`).join("") : `<p class="text-center text-body-secondary p-4">You're all caught up.</p>`;
}

/* ---------- Render ---------- */
function render() {
    const u = state.me;
    if (!u) return;
    $("#meAvatar").innerHTML = avatarHtml(u, "avatar-sm");
    $("#meName").textContent = fullName(u);
    $("#meEmail").textContent = state.email;
    $("#heroName").textContent = u.first;

    renderStats();
    renderBadges();
    renderNotifications();
    if (state.view === "discover") {
        renderCategories();
        renderHobbies();
    }
    if (state.view === "people") renderPeople();
    if (state.view === "requests") renderRequests();
    if (state.view === "messages") renderMessages();
    if (state.view === "availability") renderAvailability();
    if (state.view === "profile") renderProfile();
}

/* ---------- Events ---------- */
function wireEvents() {
    document.addEventListener("click", (e) => {
        const t = e.target.closest("[data-view],[data-category],[data-toggle-hobby],[data-person],[data-add-friend],[data-hi-gem],[data-message],[data-conv],[data-preset],[data-logout],[data-auth-pane],[data-reveal],[data-accept],[data-decline],[data-delete-request],[data-edit-profile]");
        if (!t) return;

        if (t.dataset.logout !== undefined) {
            e.preventDefault();
            logout();
        } else if (t.dataset.authPane) {
            e.preventDefault();
            showAuthPane(t.dataset.authPane);
        } else if (t.dataset.reveal) {
            const input = document.getElementById(t.dataset.reveal);
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            t.innerHTML = `<i class="bi ${show ? "bi-eye-slash" : "bi-eye"}"></i>`;
            t.setAttribute("aria-label", show ? "Hide password" : "Show password");
        } else if (t.dataset.editProfile !== undefined) {
            e.preventDefault();
            editProfile();
        } else if (t.dataset.view) {
            e.preventDefault();
            bootstrap.Modal.getInstance($("#personModal"))?.hide();
            if (t.dataset.view === "messages" && t.closest(".bottom-tabs, .app-navbar")) state.chatOpen = false;
            showView(t.dataset.view);
        } else if (t.dataset.category) {
            state.category = t.dataset.category;
            renderCategories();
            renderHobbies();
        } else if (t.dataset.toggleHobby) {
            e.stopPropagation();
            toggleHobby(t.dataset.toggleHobby, t);
        } else if (t.dataset.person) {
            e.preventDefault();
            openPerson(t.dataset.person);
        } else if (t.dataset.addFriend) {
            e.stopPropagation();
            addFriend(t.dataset.addFriend, t);
        } else if (t.dataset.hiGem) {
            e.stopPropagation();
            openHiGem(t.dataset.hiGem);
        } else if (t.dataset.message) {
            e.stopPropagation();
            openConversation(t.dataset.message);
        } else if (t.dataset.accept) respondRequest(t.dataset.accept, true, t);
        else if (t.dataset.decline) {
            if (demoBlocked()) return;
            askConfirm("Decline this request?", "They'll see it was declined. You can still match later.", "Decline", () => respondRequest(t.dataset.decline, false));
        } else if (t.dataset.deleteRequest) deleteRequest(t.dataset.deleteRequest);
        else if (t.dataset.conv) {
            state.activeConv = t.dataset.conv;
            state.chatOpen = true;
            renderMessages();
            $("#chatText").focus({preventScroll: true});
        } else if (t.dataset.preset) applyPreset(t.dataset.preset);
    });

    // Auth
    $("#pane-login").addEventListener("submit", handleLogin);
    $("#pane-signup").addEventListener("submit", handleSignup);
    $("#authPane-forgot").addEventListener("submit", handleForgot);
    $("#authPane-reset").addEventListener("submit", handleReset);
    $("#startDemo").addEventListener("click", startDemo);
    $$(".auth-tabs [data-bs-toggle]").forEach((tab) => tab.addEventListener("shown.bs.tab", () => hideAlert($("#authAlert"))));

    // Profile form
    $("#onboardForm").addEventListener("submit", handleProfileSubmit);
    $("#onboardCancel").addEventListener("click", () => {
        showScreen("app");
        showView("profile", {scroll: false});
    });
    $("#obBio").addEventListener("input", (e) => {
        $("#obBioCount").textContent = `${e.target.value.length} / 280`;
    });
    $("#obUsername").addEventListener("input", (e) => {
        e.target.value = e.target.value.replace(/[^A-Za-z0-9_]/g, "");
    });
    $("#obPhoto").addEventListener("change", handlePhotoPick);
    $("#obPhotoRemove").addEventListener("click", () => {
        state.pendingPhoto = "remove";
        renderPhotoPreview(state.profileMode === "join" ? null : state.me);
    });
    for (const id of ["#obFirst", "#obLast"]) $(id).addEventListener("input", () => {
        if (!$("#obPhotoPreview img")) renderPhotoPreview(state.profileMode === "join" ? null : state.me);
    });
    $("#obHobbies").addEventListener("change", () => $("#obHobbiesError").classList.add("d-none"));
    $("#obSlots").addEventListener("change", () => $("#obSlotsError").classList.add("d-none"));

    // App
    $("#hobbySearch").addEventListener("input", (e) => {
        state.search = e.target.value;
        renderHobbies();
    });
    $("#searchForm").addEventListener("submit", (e) => {
        e.preventDefault();
        runSearch();
    });
    $("#searchReset").addEventListener("click", () => runSearch({reset: true, quiet: true}));
    $("#qZip").addEventListener("input", (e) => {
        e.target.value = e.target.value.replace(/\D/g, "").slice(0, 5);
    });
    $("#availabilityForm").addEventListener("submit", (e) => {
        e.preventDefault();
        saveAvailability(e.currentTarget);
    });

    $("#hiGemForm").addEventListener("submit", sendHiGem);
    $("#hiGemText").addEventListener("input", (e) => {
        $("#hiGemCount").textContent = `${e.target.value.length} / 200`;
    });
    $("#confirmOk").addEventListener("click", () => {
        bootstrap.Modal.getInstance($("#confirmModal")).hide();
        const action = confirmAction;
        confirmAction = null;
        action?.();
    });
    $("#deleteAccountForm").addEventListener("submit", deleteAccount);
    $("#deleteConfirmText").addEventListener("input", (e) => {
        $("#deleteAccountForm [type=submit]").disabled = e.target.value !== "DELETE";
    });
    document.addEventListener("submit", (e) => {
        if (e.target.matches("[data-reply-form]")) {
            e.preventDefault();
            replyHiGem(e.target);
        }
    });

    $("#chatBack").addEventListener("click", () => {
        state.chatOpen = false;
        renderMessages();
    });
    $("#chatForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const input = $("#chatText");
        const text = input.value.trim();
        if (!text || !state.activeConv) return;
        input.value = "";
        sendChat(text);
    });

    // Opening the notifications panel marks everything as read.
    $("#notificationsPanel").addEventListener("shown.bs.offcanvas", () => {
        if (!state.notifications.some((n) => !n.read)) return;
        state.notifications.forEach((n) => {
            n.read = true;
        });
        $("#notifBadge").classList.add("d-none");
        if (!isDemo()) api("/api/notifications/read", {method: "POST"}).catch(() => null);
    });
    $("#notificationsPanel").addEventListener("hidden.bs.offcanvas", renderNotifications);

    // Catch up as soon as the tab comes back into view.
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && state.me) pollBackground();
    });
}

boot();

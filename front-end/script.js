/* DAZWMe front-end (demo mode)
 * ---------------------------------------------------------------
 * The data below mirrors the files in /sample_data so the UI works
 * without a backend. Changes live only in the browser tab.
 * To use real data, replace the DEMO arrays with fetch() calls to
 * the API (e.g. GET /hobbies, GET/PATCH /availability).
 */

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_SHORT = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };

const CATEGORIES = [
    { id: "101", name: "Reading and Learning", icon: "bi-book", color: "#23638F" },
    { id: "102", name: "Fitness and Outdoors", icon: "bi-tree", color: "#5E7A52" },
    { id: "103", name: "Music and Arts", icon: "bi-palette", color: "#B75A79" },
];

const HOBBIES = [
    { id: "201", cat: "101", name: "Reading", desc: "Book discussions and reading partners", icon: "bi-book-half" },
    { id: "202", cat: "101", name: "History", desc: "History discussions and museum interests", icon: "bi-bank" },
    { id: "203", cat: "102", name: "Gym", desc: "Workout accountability", icon: "bi-heart-pulse" },
    { id: "204", cat: "102", name: "Hiking", desc: "Local walking and hiking interests", icon: "bi-signpost-split" },
    { id: "205", cat: "103", name: "Guitar", desc: "Practice and music collaboration", icon: "bi-music-note-beamed" },
    { id: "206", cat: "103", name: "Painting", desc: "Creative painting sessions", icon: "bi-brush" },
];

const avail = (...on) => Object.fromEntries(DAYS.map((d, i) => [d, on.includes(i)]));

const USERS = [
    { id: "001", username: "demo_alex", first: "Alex", last: "Rivera", zip: "10001", bio: "Fictional demo profile for Alex.", hobbies: ["201", "202"], availability: avail(0, 3, 5, 6), color: "#23638F" },
    { id: "002", username: "demo_jordan", first: "Jordan", last: "Lee", zip: "10002", bio: "Fictional demo profile for Jordan.", hobbies: ["202", "203"], availability: avail(1, 3, 5, 6), color: "#B75A79" },
    { id: "003", username: "demo_casey", first: "Casey", last: "Morgan", zip: "10003", bio: "Fictional demo profile for Casey.", hobbies: ["203", "204"], availability: avail(0, 3, 5, 6), color: "#5E7A52" },
    { id: "004", username: "demo_riley", first: "Riley", last: "Parker", zip: "02108", bio: "Fictional demo profile for Riley.", hobbies: ["204", "205"], availability: avail(1, 3, 5, 6), color: "#8A6F5A" },
    { id: "005", username: "demo_sam", first: "Sam", last: "Taylor", zip: "10004", bio: "Fictional demo profile for Sam.", hobbies: ["205", "206"], availability: avail(0, 3, 5, 6), color: "#3E7FB0" },
    { id: "006", username: "demo_avery", first: "Avery", last: "Quinn", zip: "02109", bio: "Fictional demo profile for Avery.", hobbies: ["206", "201"], availability: avail(1, 3, 5, 6), color: "#70415A" },
];

const FRIEND_REQUESTS = [
    { id: "301", from: "001", to: "002", status: "accepted" },
    { id: "302", from: "003", to: "004", status: "accepted" },
    { id: "303", from: "001", to: "003", status: "pending" },
    { id: "304", from: "005", to: "006", status: "declined" },
];

const BLOCKS = [{ blocker: "006", blocked: "001" }];

const CONVERSATIONS = [
    { id: "401", type: "direct", context: "Reading partners", members: ["001", "002"] },
    { id: "402", type: "direct", context: "Fitness accountability", members: ["003", "004"] },
    { id: "403", type: "group", name: "Demo Hobby Circle", members: ["002", "003", "004"] },
    { id: "404", type: "group", name: "Demo Weekend Crew", members: ["001", "002", "003", "004", "005"] },
];

const MESSAGES = [
    { conv: "401", from: "001", text: "Demo conversation 1: What would you like to do together?", at: "2026-10-20T12:00:00Z" },
    { conv: "401", from: "002", text: "This is a fictional example reply, for testing only.", at: "2026-10-20T12:05:00Z" },
    { conv: "402", from: "003", text: "Demo conversation 2: What would you like to do together?", at: "2026-10-20T12:00:00Z" },
    { conv: "402", from: "004", text: "This is a fictional example reply, for testing only.", at: "2026-10-20T12:05:00Z" },
    { conv: "403", from: "002", text: "Demo conversation 3: What would you like to do together?", at: "2026-10-20T12:00:00Z" },
    { conv: "403", from: "003", text: "This is a fictional example reply, for testing only.", at: "2026-10-20T12:05:00Z" },
    { conv: "404", from: "001", text: "Demo conversation 4: What would you like to do together?", at: "2026-10-20T12:00:00Z" },
    { conv: "404", from: "002", text: "This is a fictional example reply, for testing only.", at: "2026-10-20T12:05:00Z" },
];

const NOTIFICATIONS = [
    { user: "001", type: "welcome", text: "Welcome to DAZWMe! Save a few hobbies to start matching.", read: false, at: "2026-10-20T12:00:00Z" },
    { user: "001", type: "friend", text: "Jordan Lee accepted your friend request.", read: false, at: "2026-10-20T12:10:00Z" },
];

/* ---------- App state ---------- */
const ME_ID = "001";
const state = {
    view: "discover",
    category: "all",
    search: "",
    onlyOverlap: false,
    activeConv: null,
};

const byId = (list, id) => list.find((x) => x.id === id);
const me = () => byId(USERS, ME_ID);
const fullName = (u) => `${u.first} ${u.last}`;
const initials = (u) => (u.first[0] + u.last[0]).toUpperCase();
const freeDays = (u) => DAYS.filter((d) => u.availability[d]);
const $ = (sel) => document.querySelector(sel);

function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function avatarHtml(u, size = "") {
    return `<span class="avatar ${size}" style="--avatar-bg:${u.color}" aria-hidden="true">${initials(u)}</span>`;
}

function formatTime(iso) {
    return new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/* ---------- Toast ---------- */
let toast;
function notify(message) {
    $("#appToastBody").textContent = message;
    toast.show();
}

/* ---------- Navigation ---------- */
function showView(name) {
    state.view = name;
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("d-none", v.id !== `view-${name}`));
    document.querySelectorAll(".app-navbar .nav-link[data-view], .bottom-tabs .tab").forEach((link) => {
        const isActive = link.dataset.view === name;
        link.classList.toggle("active", isActive);
        if (isActive) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    const collapse = bootstrap.Collapse.getInstance($("#mainNav"));
    if (collapse) collapse.hide();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- Matching ---------- */
function relationship(otherId) {
    const req = FRIEND_REQUESTS.find((r) =>
        (r.from === ME_ID && r.to === otherId) || (r.to === ME_ID && r.from === otherId));
    if (!req) return "none";
    if (req.status === "accepted") return "friends";
    if (req.status === "pending") return req.from === ME_ID ? "sent" : "received";
    return "none";
}

function isBlocked(otherId) {
    return BLOCKS.some((b) => (b.blocker === otherId && b.blocked === ME_ID) || (b.blocker === ME_ID && b.blocked === otherId));
}

function matchesFor() {
    const mine = me();
    return USERS
        .filter((u) => u.id !== ME_ID && !isBlocked(u.id))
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
    const chips = [{ id: "all", name: "All" }, ...CATEGORIES];
    $("#categoryFilters").innerHTML = chips.map((c) => `
        <button type="button" class="btn chip ${state.category === c.id ? "active" : ""}" data-category="${c.id}"
                aria-pressed="${state.category === c.id}">
            ${c.icon ? `<i class="bi ${c.icon} me-1"></i>` : ""}${escapeHtml(c.name)}
        </button>`).join("");
}

function renderHobbies() {
    const q = state.search.trim().toLowerCase();
    const list = HOBBIES.filter((h) =>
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
        const cat = byId(CATEGORIES, h.cat);
        const saved = me().hobbies.includes(h.id);
        const fans = USERS.filter((u) => u.id !== ME_ID && u.hobbies.includes(h.id)).length;
        return `
        <div class="col-sm-6 col-xl-4">
            <div class="card hobby-card h-100 ${saved ? "saved" : ""}" style="--cat-color:${cat.color}; animation-delay:${i * 40}ms">
                <div class="card-body d-flex flex-column">
                    <div class="d-flex align-items-start gap-3 mb-3">
                        <div class="hobby-icon"><i class="bi ${h.icon}"></i></div>
                        <div class="flex-grow-1">
                            <h3 class="h5 fw-bold mb-1">${escapeHtml(h.name)}</h3>
                            <span class="badge badge-cat rounded-pill">${escapeHtml(cat.name)}</span>
                        </div>
                    </div>
                    <p class="text-body-secondary flex-grow-1">${escapeHtml(h.desc)}</p>
                    <div class="d-flex justify-content-between align-items-center">
                        <small class="text-body-secondary"><i class="bi bi-people me-1"></i>${fans} ${fans === 1 ? "person" : "people"}</small>
                        <button type="button" class="btn btn-sm ${saved ? "btn-rose" : "btn-outline-primary"}" data-toggle-hobby="${h.id}"
                                aria-pressed="${saved}">
                            <i class="bi ${saved ? "bi-heart-fill" : "bi-heart"} me-1"></i>${saved ? "Saved" : "Save"}
                        </button>
                    </div>
                </div>
            </div>
        </div>`;
    }).join("");
}

function toggleHobby(id) {
    const mine = me();
    const hobby = byId(HOBBIES, id);
    if (mine.hobbies.includes(id)) {
        mine.hobbies = mine.hobbies.filter((h) => h !== id);
        notify(`Removed ${hobby.name} from your hobbies.`);
    } else {
        mine.hobbies.push(id);
        notify(`Saved ${hobby.name}! We'll find people who love it too.`);
    }
    render();
}

/* ---------- People ---------- */
function dayDots(u) {
    return `<div class="day-dots" aria-label="Free days">${DAYS.map((d) => {
        const cls = u.availability[d] && me().availability[d] ? "both" : u.availability[d] ? "on" : "";
        return `<span class="day-dot ${cls}" title="${DAY_SHORT[d]}">${DAY_SHORT[d][0]}</span>`;
    }).join("")}</div>`;
}

function relationshipButton(u, extraClass = "btn-sm") {
    const rel = relationship(u.id);
    if (rel === "friends") return `<button class="btn ${extraClass} btn-outline-primary" data-message="${u.id}"><i class="bi bi-chat-dots me-1"></i>Message</button>`;
    if (rel === "sent") return `<button class="btn ${extraClass} btn-light" disabled><i class="bi bi-hourglass-split me-1"></i>Requested</button>`;
    return `<button class="btn ${extraClass} btn-primary" data-add-friend="${u.id}"><i class="bi bi-person-plus me-1"></i>Connect</button>`;
}

function renderPeople() {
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
                <div class="card-body">
                    <div class="d-flex align-items-center gap-3 mb-3">
                        ${avatarHtml(u)}
                        <div class="flex-grow-1 min-w-0">
                            <h3 class="h6 fw-bold mb-0">
                                <a href="#" class="stretched-link text-reset text-decoration-none" data-person="${u.id}">${escapeHtml(u.first)}</a>
                                ${relationship(u.id) === "friends" ? '<i class="bi bi-patch-check-fill text-primary ms-1" title="Friend"></i>' : ""}
                            </h3>
                            <small class="text-body-secondary">@${escapeHtml(u.username)}</small>
                        </div>
                        <span class="fw-bold text-primary">${score}%</span>
                    </div>
                    <div class="progress match-meter mb-3" role="progressbar" aria-label="Match score" aria-valuenow="${score}" aria-valuemin="0" aria-valuemax="100">
                        <div class="progress-bar" style="width:${score}%"></div>
                    </div>
                    <div class="d-flex flex-wrap gap-1 mb-3">
                        ${u.hobbies.map((hid) => {
                            const h = byId(HOBBIES, hid);
                            return `<span class="badge rounded-pill ${shared.includes(hid) ? "text-bg-primary" : "badge-cat"}">${escapeHtml(h.name)}</span>`;
                        }).join("")}
                    </div>
                    <div class="d-flex justify-content-between align-items-center">
                        ${dayDots(u)}
                        <span class="position-relative" style="z-index:2">${relationshipButton(u)}</span>
                    </div>
                </div>
            </div>
        </div>`).join("");
}

function openPerson(id) {
    const m = matchesFor().find((x) => x.user.id === id);
    if (!m) return;
    const u = m.user;
    $("#personModalBody").innerHTML = `
        <div class="mb-3">${avatarHtml(u, "avatar-lg")}</div>
        <h2 class="h4 fw-bold mb-0" id="personModalTitle">${escapeHtml(u.first)}</h2>
        <p class="text-body-secondary">@${escapeHtml(u.username)}</p>
        <p>${escapeHtml(u.bio)}</p>
        <div class="row g-2 text-start my-3">
            <div class="col-6"><div class="stat-tile text-center"><div class="stat-num">${m.shared.length}</div><div class="stat-label">Shared hobbies</div></div></div>
            <div class="col-6"><div class="stat-tile text-center"><div class="stat-num">${m.overlap.length}</div><div class="stat-label">Days in common</div></div></div>
        </div>
        ${m.overlap.length ? `<p class="small text-body-secondary mb-3">You're both free on ${m.overlap.map((d) => DAY_SHORT[d]).join(", ")}.</p>` : ""}
        <div class="d-grid">${relationshipButton(u, "btn-lg")}</div>`;
    bootstrap.Modal.getOrCreateInstance($("#personModal")).show();
}

function addFriend(id) {
    FRIEND_REQUESTS.push({ id: String(Date.now()), from: ME_ID, to: id, status: "pending" });
    notify(`Friend request sent to ${byId(USERS, id).first}.`);
    render();
    if ($("#personModal").classList.contains("show")) openPerson(id);
}

function messagePerson(id) {
    let conv = CONVERSATIONS.find((c) => c.type === "direct" && c.members.includes(ME_ID) && c.members.includes(id));
    if (!conv) {
        conv = { id: String(Date.now()), type: "direct", context: "New chat", members: [ME_ID, id] };
        CONVERSATIONS.push(conv);
    }
    state.activeConv = conv.id;
    bootstrap.Modal.getInstance($("#personModal"))?.hide();
    showView("messages");
}

/* ---------- Messages ---------- */
function myConversations() {
    return CONVERSATIONS.filter((c) => c.members.includes(ME_ID));
}

function convTitle(c) {
    if (c.type === "group") return c.name;
    const other = byId(USERS, c.members.find((m) => m !== ME_ID));
    return fullName(other);
}

function convAvatar(c) {
    if (c.type === "group") return `<span class="avatar" style="--avatar-bg:var(--dz-rose)" aria-hidden="true"><i class="bi bi-people-fill"></i></span>`;
    return avatarHtml(byId(USERS, c.members.find((m) => m !== ME_ID)));
}

function renderMessages() {
    const convs = myConversations();
    if (!state.activeConv && convs.length) state.activeConv = convs[0].id;

    $("#conversationList").innerHTML = convs.map((c) => {
        const last = MESSAGES.filter((m) => m.conv === c.id).at(-1);
        return `
        <button type="button" class="list-group-item list-group-item-action d-flex gap-3 align-items-center ${c.id === state.activeConv ? "active" : ""}"
                data-conv="${c.id}" ${c.id === state.activeConv ? 'aria-current="true"' : ""}>
            ${convAvatar(c)}
            <div class="text-start min-w-0 flex-grow-1">
                <div class="fw-semibold">${escapeHtml(convTitle(c))}</div>
                <small class="text-body-secondary d-block text-truncate" style="max-width: 14rem">${last ? escapeHtml(last.text) : "Say hi 👋"}</small>
            </div>
        </button>`;
    }).join("");

    const c = byId(CONVERSATIONS, state.activeConv);
    if (!c) {
        $("#chatHeader").innerHTML = "";
        $("#chatBody").innerHTML = `<p class="text-center text-body-secondary py-5">No conversations yet. Connect with someone from People.</p>`;
        return;
    }

    const subtitle = c.type === "group"
        ? c.members.map((id) => byId(USERS, id).first).join(", ")
        : c.context;
    $("#chatHeader").innerHTML = `${convAvatar(c)}<div><div class="fw-bold">${escapeHtml(convTitle(c))}</div><small class="text-body-secondary">${escapeHtml(subtitle)}</small></div>`;

    const msgs = MESSAGES.filter((m) => m.conv === c.id);
    $("#chatBody").innerHTML = msgs.length ? msgs.map((m) => {
        const mine = m.from === ME_ID;
        const sender = byId(USERS, m.from);
        return `
        <div class="d-flex mb-3 ${mine ? "justify-content-end" : "gap-2"}">
            ${mine ? "" : avatarHtml(sender, "avatar-sm")}
            <div class="${mine ? "text-end" : ""}" style="max-width:75%">
                <div class="bubble ${mine ? "me" : "them"} d-inline-block text-start" style="max-width:100%">${escapeHtml(m.text)}</div>
                <div class="bubble-meta mt-1">${mine ? "You" : escapeHtml(sender.first)} · ${formatTime(m.at)}</div>
            </div>
        </div>`;
    }).join("") : `<p class="text-center text-body-secondary py-5">No messages yet. Break the ice!</p>`;
    $("#chatBody").scrollTop = $("#chatBody").scrollHeight;
}

function sendMessage(text) {
    MESSAGES.push({ conv: state.activeConv, from: ME_ID, text, at: new Date().toISOString() });
    renderMessages();
}

/* ---------- Availability ---------- */
function renderAvailability() {
    const a = me().availability;
    $("#dayGrid").innerHTML = DAYS.map((d) => `
        <div class="day-toggle">
            <input type="checkbox" class="btn-check" id="day-${d}" name="${d}" ${a[d] ? "checked" : ""} autocomplete="off">
            <label class="btn day-btn" for="day-${d}">${DAY_SHORT[d]}<small>${a[d] ? "Free" : "Busy"}</small></label>
        </div>`).join("");
}

function applyPreset(preset) {
    DAYS.forEach((d, i) => {
        const box = $(`#day-${d}`);
        box.checked = preset === "weekends" ? i >= 5 : preset === "weekdays" ? i < 5 : false;
        box.nextElementSibling.querySelector("small").textContent = box.checked ? "Free" : "Busy";
    });
}

function saveAvailability() {
    DAYS.forEach((d) => { me().availability[d] = $(`#day-${d}`).checked; });
    const n = freeDays(me()).length;
    notify(n ? `Availability saved: free ${n} day${n === 1 ? "" : "s"} a week.` : "Availability saved. You're marked busy all week.");
    render();
}

/* ---------- Profile ---------- */
function renderProfile() {
    const u = me();
    $("#profileAvatar").textContent = initials(u);
    $("#profileTitle").textContent = fullName(u);
    $("#profileHandle").textContent = `@${u.username}`;
    $("#profileBio").textContent = u.bio;
    $("#profileHobbies").innerHTML = u.hobbies.length
        ? u.hobbies.map((id) => `<span class="badge rounded-pill text-bg-primary fs-6 fw-semibold">${escapeHtml(byId(HOBBIES, id).name)}</span>`).join("")
        : `<span class="text-body-secondary">No hobbies saved yet. <a href="#" data-view="discover">Browse hobbies</a></span>`;
    const days = freeDays(u);
    $("#profileDays").innerHTML = days.length
        ? days.map((d) => `<span class="badge rounded-pill badge-cat fs-6">${DAY_SHORT[d]}</span>`).join("")
        : `<span class="text-body-secondary">Busy all week. <a href="#" data-view="availability">Set availability</a></span>`;
}

/* ---------- Notifications ---------- */
function renderNotifications() {
    const mine = NOTIFICATIONS.filter((n) => n.user === ME_ID).slice().reverse();
    const unread = mine.filter((n) => !n.read).length;
    const badge = $("#notifBadge");
    badge.textContent = unread;
    badge.classList.toggle("d-none", unread === 0);

    $("#notificationList").innerHTML = mine.length ? mine.map((n) => `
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
    $("#meAvatar").textContent = initials(u);
    $("#meAvatar").style.setProperty("--avatar-bg", u.color);
    $("#meName").textContent = fullName(u);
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
document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-view],[data-category],[data-toggle-hobby],[data-person],[data-add-friend],[data-message],[data-conv],[data-preset]");
    if (!t) return;

    if (t.dataset.view) { e.preventDefault(); bootstrap.Modal.getInstance($("#personModal"))?.hide(); showView(t.dataset.view); }
    else if (t.dataset.category) { state.category = t.dataset.category; renderCategories(); renderHobbies(); }
    else if (t.dataset.toggleHobby) toggleHobby(t.dataset.toggleHobby);
    else if (t.dataset.person) { e.preventDefault(); openPerson(t.dataset.person); }
    else if (t.dataset.addFriend) { e.stopPropagation(); addFriend(t.dataset.addFriend); }
    else if (t.dataset.message) { e.stopPropagation(); messagePerson(t.dataset.message); }
    else if (t.dataset.conv) { state.activeConv = t.dataset.conv; renderMessages(); }
    else if (t.dataset.preset) applyPreset(t.dataset.preset);
});

document.addEventListener("DOMContentLoaded", () => {
    toast = bootstrap.Toast.getOrCreateInstance($("#appToast"), { delay: 2800 });

    $("#hobbySearch").addEventListener("input", (e) => { state.search = e.target.value; renderHobbies(); });
    $("#onlyOverlap").addEventListener("change", (e) => { state.onlyOverlap = e.target.checked; renderPeople(); });

    $("#dayGrid").addEventListener("change", (e) => {
        if (e.target.matches(".btn-check")) e.target.nextElementSibling.querySelector("small").textContent = e.target.checked ? "Free" : "Busy";
    });
    $("#availabilityForm").addEventListener("submit", (e) => { e.preventDefault(); saveAvailability(); });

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
        NOTIFICATIONS.forEach((n) => { if (n.user === ME_ID) n.read = true; });
        $("#notifBadge").classList.add("d-none");
    });
    $("#notificationsPanel").addEventListener("hidden.bs.offcanvas", renderNotifications);

    render();
});

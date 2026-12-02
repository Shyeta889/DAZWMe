"""Generate the DAZWMe pitch deck (PowerPoint, 7 slides).

Slides stay visual and light on words; the talk track lives in the speaker notes.

Usage (needs python-pptx, which is not part of the app's requirements):
    pip install python-pptx
    python docs/pitch-deck/build_deck.py

Writes front-end/DAZWMe-Pitch-Deck.pptx so the deck is downloadable from the site.
"""

from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "front-end" / "DAZWMe-Pitch-Deck.pptx"

# ---------- Brand palette (from front-end/style.css) ----------
NAVY = RGBColor(0x17, 0x2E, 0x45)
BLUE = RGBColor(0x23, 0x63, 0x8F)
SKY = RGBColor(0x74, 0xB8, 0xE3)
MIST = RGBColor(0xE1, 0xEF, 0xFA)
CLOUD = RGBColor(0xF1, 0xF8, 0xFD)
ROSE = RGBColor(0xB7, 0x5A, 0x79)
BLUSH = RGBColor(0xF9, 0xD6, 0xE3)
SAGE = RGBColor(0x5E, 0x7A, 0x52)
SAGE_LT = RGBColor(0xE3, 0xEB, 0xDD)
SLATE = RGBColor(0x48, 0x61, 0x76)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
LINE = RGBColor(0xB9, 0xCF, 0xE0)
EDGE = RGBColor(0x9D, 0xB8, 0xCE)
MSG_LT = RGBColor(0xDD, 0xE4, 0xEC)

FONT = "Calibri"

DOMAINS = {
    "People": (BLUE, MIST),
    "Hobbies": (SAGE, SAGE_LT),
    "Social": (ROSE, BLUSH),
    "Messaging": (NAVY, MSG_LT),
}
STATUS = {"LIVE": (SAGE_LT, SAGE), "BUILT": (MIST, BLUE), "DESIGNED": (BLUSH, ROSE)}

# The 16 tables (from empty_templates/*.csv): number -> (name, domain)
TABLES = {
    1: ("app_user", "People"), 2: ("hobby_category", "Hobbies"), 3: ("hobby", "Hobbies"),
    4: ("user_profile", "People"), 5: ("user_availability", "People"),
    6: ("user_hobby", "Hobbies"), 7: ("notification", "People"),
    8: ("friend_request", "Social"), 9: ("friendship", "Social"), 10: ("user_block", "Social"),
    11: ("conversation", "Messaging"), 12: ("conversation_participant", "Messaging"),
    13: ("message", "Messaging"), 14: ("direct_conversation", "Messaging"),
    15: ("group_conversation", "Messaging"), 16: ("message_attachment", "Messaging"),
}

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]
SLIDE_NO = [0]


# ---------- Drawing helpers ----------
def box(slide, x, y, w, h, fill=WHITE, line=None, shape=MSO_SHAPE.ROUNDED_RECTANGLE,
        radius=0.08, line_w=0.75):
    s = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill is None:
        s.fill.background()
    else:
        s.fill.solid()
        s.fill.fore_color.rgb = fill
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = line
        s.line.width = Pt(line_w)
    sp_pr = s._element.spPr
    if sp_pr.find(qn("a:effectLst")) is None:
        sp_pr.append(sp_pr.makeelement(qn("a:effectLst"), {}))
    if shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        s.adjustments[0] = radius
    return s


def text(slide, x, y, w, h, content, size=16, color=NAVY, bold=False, align=PP_ALIGN.LEFT,
         anchor=MSO_ANCHOR.TOP, italic=False, spacing=1.0):
    """content: str, or a list of paragraphs; each paragraph is a str or a list of
    (text, {overrides}) runs."""
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    for side in ("left", "right", "top", "bottom"):
        setattr(tf, f"margin_{side}", Inches(0))
    paras = content if isinstance(content, list) else [content]
    for i, para in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        for run_text, opts in (para if isinstance(para, list) else [(para, {})]):
            r = p.add_run()
            r.text = run_text
            f = r.font
            f.name = FONT
            f.size = Pt(opts.get("size", size))
            f.bold = opts.get("bold", bold)
            f.italic = opts.get("italic", italic)
            f.color.rgb = opts.get("color", color)
    return tb


def connector(slide, x1, y1, x2, y2, color=EDGE, width=1.5, dash=False, arrow=False):
    c = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1),
                                   Inches(x2), Inches(y2))
    c.line.color.rgb = color
    c.line.width = Pt(width)
    ln = c.line._get_or_add_ln()
    if dash:
        ln.append(ln.makeelement(qn("a:prstDash"), {"val": "dash"}))
    if arrow:
        ln.append(ln.makeelement(qn("a:tailEnd"), {"type": "triangle", "w": "med", "len": "med"}))
    return c


def pill(slide, x, y, w, h, label, fill, color=WHITE, size=11):
    s = box(slide, x, y, w, h, fill=fill, radius=0.5)
    tf = s.text_frame
    for side in ("left", "right", "top", "bottom"):
        setattr(tf, f"margin_{side}", Inches(0.02))
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = label
    r.font.name = FONT
    r.font.size = Pt(size)
    r.font.bold = True
    r.font.color.rgb = color
    return s


def status_pill(slide, x, y, status, w=1.2, h=0.34, size=10.5):
    fill, color = STATUS[status]
    return pill(slide, x, y, w, h, status, fill, color=color, size=size)


def new_slide(kicker=None, title=None, bg=CLOUD, notes="", footer=True):
    slide = prs.slides.add_slide(BLANK)
    SLIDE_NO[0] += 1
    box(slide, 0, 0, 13.333, 7.5, fill=bg, shape=MSO_SHAPE.RECTANGLE).name = "Background"
    if kicker:
        text(slide, 0.6, 0.42, 9, 0.35, kicker.upper(), size=12, color=ROSE, bold=True)
    if title:
        text(slide, 0.6, 0.72, 12.1, 0.8, title, size=30, color=NAVY, bold=True)
    if footer:
        text(slide, 0.6, 7.05, 4, 0.3, [[("DAZWMe", {"bold": True, "color": BLUE}),
                                        ("  ·  Where hobbies meet", {"color": SLATE})]], size=10)
        text(slide, 11.73, 7.05, 1.0, 0.3, str(SLIDE_NO[0]), size=10, color=SLATE,
             align=PP_ALIGN.RIGHT)
    slide.notes_slide.notes_text_frame.text = notes.strip()
    return slide


# =====================================================================
# 1. Title
# =====================================================================
s = new_slide(bg=NAVY, footer=False, notes="""
Hi everyone, and thanks for being here. This is DAZWMe, short for "Do Awesome Zhit With Me."

In the next few minutes I'll cover four things:
1. The problem we're solving: making friends got harder after 2020.
2. Our answer, and who it's for.
3. What we've built so far, including the 16 tables in our data model.
4. How the systems connect end to end, from GitHub to PostgreSQL.
""")
box(s, 8.4, -1.2, 6.5, 6.5, fill=BLUE, shape=MSO_SHAPE.OVAL)
box(s, 10.2, 3.9, 4.4, 4.4, fill=ROSE, shape=MSO_SHAPE.OVAL)
box(s, 9.1, 4.7, 1.2, 1.2, fill=SKY, shape=MSO_SHAPE.OVAL)
box(s, 0.9, 1.25, 1.0, 1.0, fill=ROSE, radius=0.28)
text(s, 0.9, 1.25, 1.0, 1.0, "D", size=40, color=WHITE, bold=True, align=PP_ALIGN.CENTER,
     anchor=MSO_ANCHOR.MIDDLE)
text(s, 0.9, 2.55, 8, 1.2, "DAZWMe", size=72, color=WHITE, bold=True)
text(s, 0.9, 3.75, 8, 0.5, "Do Awesome Zhit With Me", size=22, color=SKY, bold=True)
text(s, 0.9, 4.55, 7.2, 1.0, "Where hobbies meet at the right time and the right place.",
     size=26, color=WHITE)

# =====================================================================
# 2. The problem
# =====================================================================
s = new_slide("The problem", "Since 2020, making a friend got harder", notes="""
Since 2020 and the COVID pandemic, a lot of people have found it hard to make a friend.

Lockdowns closed the places where friendships usually start: classrooms, sports teams, clubs, part-time jobs, the places people just hang out. When those spaces came back, many of us were out of practice. Reaching out to someone new felt awkward, especially after years spent behind screens.

The numbers back this up. In 1990, 3% of U.S. adults said they had no close friends. By 2021 that was 12%, four times as many. (Survey Center on American Life, "The State of American Friendship," 2021.)

In 2023 the U.S. Surgeon General issued an advisory calling it an "epidemic of loneliness and isolation," and said loneliness hurts health as much as smoking up to 15 cigarettes a day.

It starts young. Teenagers lost formative years of in-person connection. Adults who move, change jobs or change schools are starting from zero too.

Social apps don't fix this. They're built for followers and likes, not for actually doing something together.

[Check the latest figures before presenting.]
""")
stats = [
    ("3% → 12%", "U.S. adults with no close friends\n1990 → 2021", "Survey Center on American Life, 2021",
     NAVY, WHITE, SKY),
    ("2023", "Surgeon General: an “epidemic\nof loneliness and isolation”",
     "U.S. Surgeon General's Advisory, 2023", WHITE, ROSE, NAVY),
]
for i, (big, label, src, fill, big_c, label_c) in enumerate(stats):
    x = 0.6 + i * 6.2
    box(s, x, 1.9, 5.95, 4.6, fill=fill, line=None if fill == NAVY else LINE, radius=0.05)
    text(s, x + 0.5, 2.3, 5.2, 1.6, big, size=60, color=big_c, bold=True)
    text(s, x + 0.5, 4.0, 5.0, 1.2, label, size=22, color=label_c, spacing=1.1)
    text(s, x + 0.5, 5.85, 5.0, 0.4, src, size=12, italic=True,
         color=LINE if fill == NAVY else SLATE)

# =====================================================================
# 3. Our answer
# =====================================================================
s = new_slide("Our answer", "Dazzle in your own way", notes="""
That's where DAZWMe comes in. Starting at age 13, DAZWMe helps you find awesome people to "dazzle" in your own way, while doing the thing you both like to do.

It's hobby-first, not swipe-first. You don't start with a photo; you start with what you love to do and when you're free.

Four ideas drive the product:
- Hobbies meet. You pick hobbies from a catalog grouped by category, and matches are ranked by the hobbies you share.
- Right time. You mark the days you're free each week, and we show people who are free when you are.
- Right place. Every account has a zip code, so people and plans stay local.
- Safe by design. You send a friend request before you can chat. Seven privacy toggles control what others see: first name, last name, email, phone, zip code, availability and friend list. Blocking someone is one tap, and blocked people never show up in matches.

Who it's for: teens finding their people beyond one classroom, students or people new to town building a circle, and adults rebuilding a social life after 2020.

The journey is simple: sign up, pick your hobbies, set your week, get matched, connect, then chat and go do the thing.
""")
box(s, 0.6, 1.75, 4.0, 4.95, fill=NAVY, radius=0.05)
text(s, 0.95, 2.15, 3.4, 0.4, "STARTING AT AGE", size=14, color=SKY, bold=True)
text(s, 0.95, 2.6, 3.4, 2.0, "13+", size=96, color=WHITE, bold=True)
pillars = [("Hobbies meet", "What you love", SAGE), ("Right time", "When you're free", BLUE),
           ("Right place", "Where you are", NAVY), ("Safe by design", "Who you let in", ROSE)]
for i, (t, sub, c) in enumerate(pillars):
    x = 4.9 + (i % 2) * 4.0
    y = 1.75 + (i // 2) * 2.55
    box(s, x, y, 3.8, 2.4, fill=WHITE, line=LINE, radius=0.06)
    box(s, x, y + 0.35, 0.09, 1.7, fill=c, shape=MSO_SHAPE.RECTANGLE)
    text(s, x + 0.4, y + 0.55, 3.3, 0.7, t, size=26, bold=True, color=NAVY)
    text(s, x + 0.4, y + 1.3, 3.2, 0.5, sub, size=18, color=SLATE)

# =====================================================================
# 4. The build
# =====================================================================
s = new_slide("The build", "What we built", notes="""
Here's what we've built so far, in four layers.

Front end (live). A mobile-first web app in plain HTML, CSS and JavaScript, styled with Bootstrap 5 and Bootstrap Icons. Phones get a bottom tab bar; bigger screens get a top navbar. It has five screens:
- Discover: a welcome banner and a searchable hobby catalog with category filters and Save buttons.
- People: suggested matches ranked by shared hobbies and overlapping free days, with a match meter. Blocked users are hidden.
- Messages: direct and group chats.
- Availability: a seven-day picker with Weekends, Weekdays and Clear shortcuts.
- Profile: your saved hobbies and free days, plus notifications.
It's live on Netlify now in demo mode, using fictional sample data and signed in as a demo user named Alex.

API (built). A Python FastAPI service run with uvicorn. Endpoints are working for availability (read, create, update and delete your week) and for hobbies (browse the catalog, save and un-save a hobby). Every data endpoint requires sign-in with a Bearer token, and Pydantic rejects bad input before it reaches the database.

Database (designed). PostgreSQL hosted on Supabase: 16 tables in four domains, with an empty CSV template for each table and 78 rows of fictional sample data. More on the 16 tables next.

Delivery (live). The code lives on GitHub. Merging a pull request to main makes Netlify publish the site to its global CDN over HTTPS. There's no build step.

The labels: Live means running on the site today. Built means the code exists and runs locally. Designed means the schema and seed data are ready.
""")
layers = [("Front end", "Bootstrap 5", BLUE, "LIVE"), ("API", "Python · FastAPI", SAGE, "BUILT"),
          ("Database", "PostgreSQL", ROSE, "DESIGNED"), ("Delivery", "GitHub → Netlify", NAVY, "LIVE")]
for i, (t, sub, c, status) in enumerate(layers):
    x = 0.6 + i * 3.08
    box(s, x, 1.85, 2.9, 4.6, fill=WHITE, line=LINE, radius=0.05)
    box(s, x, 1.85, 2.9, 0.22, fill=c, radius=0.5)
    box(s, x, 1.97, 2.9, 0.1, fill=c, shape=MSO_SHAPE.RECTANGLE)
    text(s, x + 0.3, 2.6, 2.4, 0.8, t, size=30, bold=True, color=NAVY)
    text(s, x + 0.3, 3.45, 2.4, 0.9, sub, size=18, color=SLATE)
    status_pill(s, x + 0.3, 5.6, status, w=1.45, h=0.42, size=12)
text(s, 0.6, 6.6, 12.1, 0.35, [[("LIVE", {"bold": True, "color": SAGE}), (" on the site    ", {}),
                                ("BUILT", {"bold": True, "color": BLUE}), (" runs locally    ", {}),
                                ("DESIGNED", {"bold": True, "color": ROSE}), (" schema + seed data", {})]],
     size=12, color=SLATE)

# =====================================================================
# 5. The 16 ERDs
# =====================================================================
s = new_slide("The 16 ERDs", "16 tables, 4 domains", notes="""
This is our data model: 16 tables in four color-coded domains. app_user is the hub in the middle; almost every table points back to a user.

People (blue)
- 01 app_user: username, email, first and last name, phone, zip code.
- 04 user_profile: bio, a favorite hobby category, and seven "visible" true/false switches. One-to-one with app_user.
- 05 user_availability: one true/false value for each day, Monday to Sunday. Also one-to-one with app_user.
- 07 notification: type, message, a silent flag and read/unread status.

Hobbies (green)
- 02 hobby_category groups the catalog; each category has many hobbies.
- 03 hobby: name, description, category, and the user who created it.
- 06 user_hobby: the many-to-many bridge between users and the hobbies they save.

Social (pink)
- 08 friend_request: sender, recipient and status (pending or accepted).
- 09 friendship: created when a request is accepted, and points back to that request.
- 10 user_block: who blocked whom. Blocked users are hidden in both directions.
All three reference app_user twice, so each one links two users.

Messaging (navy)
- 11 conversation is the parent table. Its type, direct or group, decides which of two child tables applies: 14 direct_conversation (with the matching context, like "Reading partners") or 15 group_conversation (with a group name).
- 12 conversation_participant links users to conversations, many-to-many.
- 13 message: text, sender, conversation and timestamp.
- 16 message_attachment: files on a message, numbered per message. Its key is the message ID plus an attachment number.

The bridge tables use two-column primary keys, so the database itself prevents duplicates, like saving the same hobby twice.
""")
cols_x = [1.45, 3.85, 6.67, 9.45, 11.85]
rows_y = [2.05, 3.6, 5.0, 6.25]
pos = {2: (0, 0), 4: (1, 0), 5: (2, 0), 7: (3, 0), 8: (4, 0),
       3: (0, 1), 1: (2, 1), 9: (4, 1),
       6: (1, 2), 12: (2, 2), 13: (3, 2), 10: (4, 2),
       14: (1, 3), 11: (2, 3), 15: (3, 3), 16: (4, 3)}
edges = [(4, 1), (5, 1), (7, 1), (8, 1), (9, 1), (10, 1), (13, 1), (12, 1), (6, 1), (3, 1),
         (3, 2), (4, 2), (6, 3), (9, 8), (12, 11), (13, 11), (14, 11), (15, 11), (16, 13)]


def center(no):
    c, r = pos[no]
    return cols_x[c], rows_y[r]


for a, b in edges:
    (x1, y1), (x2, y2) = center(a), center(b)
    connector(s, x1, y1, x2, y2)
for no, (c, r) in pos.items():
    name, domain = TABLES[no]
    dark, light = DOMAINS[domain]
    hub = no == 1
    w, h = (2.5, 0.85) if hub else (2.3, 0.58)
    x, y = cols_x[c] - w / 2, rows_y[r] - h / 2
    box(s, x, y, w, h, fill=dark if hub else light, line=dark, radius=0.2, line_w=1.25)
    text(s, x + 0.05, y, w - 0.1, h, [[(f"{no:02d}  ", {"color": SKY if hub else dark}), (name, {})]],
         size=16 if hub else (10 if len(name) > 20 else 11 if len(name) > 17 else 12.5), color=WHITE if hub else NAVY,
         bold=True, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
for i, (dname, (dark, light)) in enumerate(DOMAINS.items()):
    y = 4.75 + i * 0.4
    box(s, 0.55, y, 0.32, 0.26, fill=light, line=dark, radius=0.2)
    text(s, 0.98, y - 0.03, 1.5, 0.32, dname, size=13, bold=True)

# =====================================================================
# 6. End to end
# =====================================================================
s = new_slide("End to end", "Systems & databases", notes="""
Here's how everything connects, in two lanes.

Top lane: build and ship.
1. A developer writes code (Python for the API; HTML, CSS and JavaScript for the app) and pushes a branch to GitHub.
2. On GitHub we open a pull request, review it, and merge it to main. The repository is DSWMSO.
3. The merge triggers a Netlify build. netlify.toml tells it to publish the front-end folder; no build step is needed.
4. Netlify serves the site on its global CDN with HTTPS at dazwme-b4rr.netlify.app. Bootstrap and the fonts load from public CDNs (jsDelivr and Google Fonts).

Bottom lane: one request at runtime. Take "save my free days":
1. Browser. The user toggles Saturday and Sunday and taps Save. The app sends PATCH /availability with the user's sign-in token.
2. FastAPI. Pydantic checks the request: only weekday names, only true or false. Bad input gets a 422.
3. Supabase Auth. FastAPI checks the token with Supabase Auth to confirm who the user is. An expired token gets a 401.
4. Supabase API. FastAPI passes the user's own token along, so the database's row-level security rules run as that user and nobody can edit someone else's data.
5. PostgreSQL. It updates that user's row in user_availability. If no row exists, the user gets a 404. Duplicates and missing related records become friendly 409 errors.
The updated row comes back as JSON, the screen updates, and matches refresh with the new free days.

The 16 tables are seeded from our CSV templates and fictional sample data.

Status today: the front end and delivery pipeline are live. The API and sign-in check are built and run locally. The database schema is designed and seeded.
""")


def node(x, y, w, h, title, sub, color, status=None, title_size=17):
    box(s, x, y, w, h, fill=WHITE, line=color, radius=0.1, line_w=1.5)
    box(s, x, y, w, 0.13, fill=color, radius=0.5)
    text(s, x + 0.1, y + 0.3, w - 0.2, 0.45, title, size=title_size, bold=True,
         align=PP_ALIGN.CENTER)
    text(s, x + 0.1, y + 0.78, w - 0.2, 0.4, sub, size=12.5, color=SLATE, align=PP_ALIGN.CENTER)
    if status:
        fill, c = STATUS[status]
        pill(s, x + w / 2 - 0.6, y + h - 0.15, 1.2, 0.3, status, fill, color=c, size=9.5)


box(s, 0.6, 1.6, 12.15, 2.05, fill=WHITE, radius=0.06)
box(s, 0.6, 3.95, 12.15, 2.85, fill=WHITE, radius=0.05)
text(s, 0.85, 1.7, 4, 0.3, "BUILD & SHIP", size=11, color=ROSE, bold=True)
text(s, 0.85, 4.05, 4, 0.3, "RUNTIME", size=11, color=ROSE, bold=True)

top = [("Developer", "Writes code", SLATE), ("GitHub", "Pull request → main", NAVY),
       ("Netlify Build", "Deploys on merge", BLUE), ("Netlify CDN", "Live site · HTTPS", BLUE)]
tw, th, tstep, tx0, ty = 2.45, 1.3, 3.05, 1.0, 2.1
for i, (t, sub, c) in enumerate(top):
    x = tx0 + i * tstep
    node(x, ty, tw, th, t, sub, c)
    if i < len(top) - 1:
        connector(s, x + tw + 0.06, ty + th / 2, x + tstep - 0.06, ty + th / 2, color=NAVY,
                  width=2, arrow=True)

bottom = [("Browser", "Bootstrap UI", BLUE, "LIVE"), ("FastAPI", "Python API", SAGE, "BUILT"),
          ("Supabase Auth", "Checks sign-in", SAGE, "BUILT"),
          ("Supabase API", "Row-level security", ROSE, "BUILT"),
          ("PostgreSQL", "16 tables", ROSE, "DESIGNED")]
bw, bh, bstep, bx0, by = 2.1, 1.5, 2.42, 0.85, 4.75
for i, (t, sub, c, status) in enumerate(bottom):
    x = bx0 + i * bstep
    node(x, by, bw, bh, t, sub, c, status, title_size=15)
    if i < len(bottom) - 1:
        connector(s, x + bw + 0.05, by + bh / 2, x + bstep - 0.05, by + bh / 2, color=NAVY,
                  width=2, arrow=True)

# CDN serves the browser: dashed elbow through the gap between the lanes
cdn_cx = tx0 + 3 * tstep + tw / 2
browser_cx = bx0 + bw / 2
gap_y = 3.8
connector(s, cdn_cx, ty + th, cdn_cx, gap_y, color=BLUE, width=1.5, dash=True)
connector(s, cdn_cx, gap_y, browser_cx, gap_y, color=BLUE, width=1.5, dash=True)
connector(s, browser_cx, gap_y, browser_cx, by, color=BLUE, width=1.5, dash=True, arrow=True)

# =====================================================================
# 7. Close
# =====================================================================
s = new_slide(bg=NAVY, footer=False, notes="""
What's next, to go from demo to the real thing:
1. Host the API and register both routers (availability and hobbies) in one main.py.
2. Wire up the app: replace the demo data in script.js with real calls to the API.
3. Add real sign-up and login screens using Supabase Auth.
4. Enforce 13+: add a date of birth to app_user and check the minimum age at sign-up.
5. Build a matching endpoint that ranks people by shared hobbies, free days and zip code.
6. Add live chat: real-time messages, group chats and storage for attachments.

To wrap up: since 2020, making friends got harder. DAZWMe brings people together around the things they love, at the right time and the right place.

Find your people. Do the thing. Thank you! Happy to take questions.
""")
box(s, -1.5, 3.8, 5.5, 5.5, fill=BLUE, shape=MSO_SHAPE.OVAL)
box(s, 10.6, -1.3, 4.2, 4.2, fill=ROSE, shape=MSO_SHAPE.OVAL)
text(s, 0.8, 1.9, 11.7, 1.2, "Find your people. Do the thing.", size=40, color=WHITE,
     bold=True, align=PP_ALIGN.CENTER)
text(s, 0.8, 3.15, 11.7, 0.6, "Where hobbies meet at the right time and the right place.",
     size=22, color=SKY, align=PP_ALIGN.CENTER)
pill(s, 5.17, 4.3, 3.0, 0.6, "DAZWMe", ROSE, size=22)
text(s, 0.8, 5.3, 11.7, 0.5, "dazwme-b4rr.netlify.app  ·  Questions?", size=16, color=WHITE,
     align=PP_ALIGN.CENTER)

OUT.parent.mkdir(parents=True, exist_ok=True)
prs.save(OUT)
print(f"Wrote {OUT} ({SLIDE_NO[0]} slides)")

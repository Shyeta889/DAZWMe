# DAZWMe · Do Awesome Zhit With Me

Find people nearby who share your hobbies and are free at the same time.
Live site: https://dazwme-b4rr.netlify.app

## How the live site works

| Part | Language | Files |
|---|---|---|
| Web page | HTML, CSS (Bootstrap 5 + media queries), JavaScript | `front-end/index.html`, `front-end/style.css`, `front-end/script.js` |
| Server (API under `/api/*`) | TypeScript (Netlify Server) | `netlify/server/index.ts` |
| Database (Postgres, Netlify Database) | SQL + Drizzle schema | `db/schema.ts`, `netlify/database/migrations/*/migration.sql` |
| Profile photos | Netlify Blobs | stored by `POST /api/me/photo` |
| Log-in | Netlify Identity | `front-end/script.js` |

**Log-in records.** Everyone who logs in gets a row in the `customer_account` table (email, name,
sign-up date, first and last log-in, number of log-ins), saved on their first log-in even before they
build a profile. Once they build their profile, the row links to their `app_user` record.

**Profile.** Every member enters name, street address, city, state, ZIP, phone, email (from their login),
at least one hobby, an optional photo, and their free time slots. Each day has three slots:
Morning (8 am – 12 pm), Afternoon (12 – 5 pm) and Night (5 – 10 pm or later). Address, phone and email are private.

**Search.** `GET /api/matches` runs one SQL query that joins `app_user`, `user_hobby` and
`user_availability_slot`. A match shares a hobby, lives in the same area (same first 3 ZIP digits,
or the exact ZIP) and is free in the same day and slot. Filters: hobby, ZIP, area, day, slot.

**Friends and messages (enforced on the server).**
- A friend request becomes a friendship when it's accepted. The sender can delete it only after 3 days with no answer.
- A Hi Gem becomes a friendship when the recipient replies. It expires after 7 days, can't be taken back,
  and each member gets 3 per calendar month.
- Becoming friends creates a direct conversation. Only the two friends can read or post in it.

**Add / search / delete operations:** sign-up, sending requests, Hi Gems and messages (add);
the match search (search); deleting a friend request, removing a hobby and deleting the account (delete).

**Demo.** "Explore the read-only demo" shows the fictional sample data as the user Alex.

---

## Earlier prototype: Python / FastAPI backend (not deployed)

The rest of this file describes an earlier FastAPI prototype kept for reference. The live site does not use it.


This directory contains the backend for DSWM, built using **Python and FastAPI**. It handles API requests, data validation, and application business logic.

## Project Structure

```text
backend/
├── routes/
│   └── __init__.py
├── schemas/
│   └── __init__.py
├── services/
│   └── __init__.py
├── main.py
├── requirements.txt
└── README.md
```

### Folder Descriptions

- **main.py** — Entry point for the FastAPI application.
- **routes/** — Defines API endpoints and handles incoming HTTP requests.
- **schemas.py/** — Reserved for Pydantic schemas used to validate API requests and responses.
- **services/** — Contains business logic and coordinates application operations.
- **requirements.txt** — Lists the Python dependencies required to run the backend.

### Example: Creating a Hobby API

This is an example of how our backend files work together.

1. **Service Logic (`services/`)**

   A developer creates `hobby_service.py` to write the business logic for hobbies, such as creating, updating, or retrieving hobbies.

2. **API Routes (`routes/`)**

   The developer creates `hobby_route.py` to define the actual API endpoints. These endpoints call the functions written in `hobby_service.py`.

3. **Connecting to FastAPI (`main.py`)**

   The developer registers the hobby router in `main.py`, allowing FastAPI to recognize and handle requests to those endpoints.

4. **Frontend Integration**

   The frontend can then send HTTP requests to the API endpoints, which execute the appropriate backend logic and return a response.

**Example Flow:**

`Frontend → FastAPI → Hobby Route → Hobby Service → Database`

The response is then returned to the frontend.
## Getting Started

From the `backend/` directory:

**1. Create a virtual environment**

```bash
python -m venv venv
```

**2. Activate the virtual environment (Windows PowerShell)**

```powershell
.\venv\Scripts\Activate.ps1
```

**3. Install dependencies**

```bash
python -m pip install -r requirements.txt
```

**4. Start the FastAPI server**

```bash
python -m uvicorn main:app --reload
```

## API Documentation

Once the server is running:

- **API:** http://127.0.0.1:8000
- **Interactive API Docs:** http://127.0.0.1:8000/docs   
- **Health Check:** http://127.0.0.1:8000/health

Additional endpoints and backend functionality will be implemented as development progresses.

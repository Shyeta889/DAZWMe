# Do Stuff With Me (DSWM)

Do Stuff With Me is my individual course project for finding people who share hobbies and have overlapping availability.
This README describes the planned build and local setup for the `DSWMSO` repository.

## Technology stack

| Part                    | Tool                            | Purpose                                                                             |
|-------------------------|---------------------------------|-------------------------------------------------------------------------------------|
| Source control          | GitHub (`Shyeta889/DSWMSO`)     | Stores the project files and tracks changes.                                        |
| Development             | IntelliJ IDEA                   | Used to edit the local project files.                                               |
| Frontend                | HTML, Jinja, Bootstrap, and CSS | Builds responsive pages for hobbies, availability, and matches.                     |
| Backend                 | Python and Flask                | Handles page requests, validates form input, and reads and writes database records. |
| Database                | Local PostgreSQL                | Stores users, hobbies, and availability.                                            |
| Database administration | pgAdmin 4                       | Creates the local database and runs SQL scripts.                                    |

Flask serves the website at `http://127.0.0.1:5000`. When a user submits a form, Flask processes the request, updates
PostgreSQL, and returns a page rendered with Jinja and Bootstrap.

## Planned project structure

```text
DSWMSO/
├── README.md
├── .gitignore
├── app.py
├── requirements.txt
├── templates/
├── static/
└── database/
    ├── schema.sql
    └── seed.sql
```

- `app.py` will contain the Flask application and routes.
- `requirements.txt` will list Flask and the Python dependencies needed to connect to PostgreSQL.
- `templates/` will hold the shared Bootstrap layout and page templates.
- `static/` will hold custom CSS, JavaScript, and images as needed.
- `database/schema.sql` will define tables, keys, and constraints.
- `database/seed.sql` will insert fictional records for testing.
- `.gitignore` will exclude `.venv/`, `.env`, `.idea/`, and Python cache files.

## Local setup

1. Clone `Shyeta889/DSWMSO` and open the cloned folder in IntelliJ IDEA. The local working folder on my computer is
   `C:\Users\yeta1\Documents\DSWMSO`.
2. Install Python, PostgreSQL, and pgAdmin 4 if needed.
3. In pgAdmin, connect to the local PostgreSQL server and create a database named `dswm`.
4. Once the SQL scripts are ready, open the Query Tool for `dswm`. Run `database/schema.sql` first, then
   `database/seed.sql`.
5. Once `requirements.txt` is ready, open a terminal in the project folder and run:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```

6. Configure `DATABASE_URL` and `SECRET_KEY` as environment variables for the local app. Keep credentials out of GitHub.
7. Once `app.py` is ready, start Flask from the same terminal:

   ```powershell
   .\.venv\Scripts\python.exe -m flask --app app run
   ```

8. Open `http://127.0.0.1:5000` in a browser.

## Build and test order

1. Review the course rubric and identify the required screens, database tables, and submission items.
2. Design the database schema for users, hobbies, user hobby selections, and availability. Add other tables required by
   the rubric.
3. Build the shared Bootstrap layout and complete **Edit Availability** first. Load a user's saved days, submit a
   change, then refresh the page and confirm the change persisted.
4. Add hobby browsing, hobby selection, and matching as required by the rubric.
5. Test matching with two users who share a hobby and have overlapping availability. Check that users with a shared
   hobby and no overlapping availability are excluded.
6. Check the required pages at phone and desktop widths.

## Submission

Run Flask and PostgreSQL locally for development and testing. Follow the course rubric for the required submission
format, such as a GitHub repository link, source ZIP, or demo. If a public URL is required, document the deployment
steps after hosting is selected.

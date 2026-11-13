# DSWMSO
Repository for Individual Project
# Do Stuff With Me (DSWM)

DSWM is a solo course project for finding people with shared hobbies and overlapping availability. This README describes the planned build. Use the course rubric to confirm required features and submission format.

## Stack and where it lives

| Part | Service or tool | Role |
| --- | --- | --- |
| Source code | Local project folder and optional Azure Repos Git repository | Stores this README, Flask code, templates, and SQL scripts. |
| Frontend | HTML, Jinja, Bootstrap, CSS, and JavaScript as needed | Renders responsive pages for hobbies, availability, and matches. |
| Backend | Python and Flask | Handles requests, validates input, queries PostgreSQL, and renders pages. |
| Database | Azure Database for PostgreSQL Flexible Server | Stores application records. Local PostgreSQL can be used during development. |
| Hosting | Azure App Service for Linux | Runs Flask and serves the frontend and backend from one URL. |

The browser sends requests to Flask. Flask reads or writes PostgreSQL and returns a rendered Bootstrap page.

## Planned project structure

- **README.md** — setup, build order, and deployment.
- **app.py** — Flask entry point and routes.
- **requirements.txt** — Python dependencies, including Flask and a PostgreSQL driver.
- **templates/** — shared layout and page templates.
- **static/** — custom CSS, JavaScript, and images.
- **database/schema.sql** — database tables and constraints.
- **database/seed.sql** — fictional records for testing.
- **.gitignore** — excludes the virtual environment, local credentials, and Python cache files.

## Build and run locally

1. Create a DSWM folder and put this README at its root. Initialize Git locally if desired. For a hosted copy, create a private Azure DevOps project, open **Repos**, and clone the DSWM Git repository to your computer. Commit this README there.
2. Confirm the rubric and draft the data model. Start with users, hobbies, a user-to-hobby relationship, and availability. Add other entities the rubric requires.
3. Install Python and PostgreSQL. From the project folder, create a virtual environment with **py -m venv .venv**. Once requirements.txt exists, install dependencies with **.venv\Scripts\python.exe -m pip install -r requirements.txt**.
4. Create the development database and apply database/schema.sql followed by database/seed.sql. Configure **DATABASE_URL** and **SECRET_KEY** as environment variables. Keep credentials out of source code and deployment archives.
5. Once app.py exists, run **.venv\Scripts\python.exe -m flask --app app run** and open http://127.0.0.1:5000.
6. Build the Bootstrap layout and complete **Edit Availability** first. Load saved days, submit a change, and refresh to verify that the change persisted.
7. Add hobby browsing, hobby selection, and matching as required by the rubric. Test a shared hobby with overlapping availability and a shared hobby with no overlap. Check the required pages at phone and desktop widths.

## Deploy if a live URL is required

1. Create an Azure Database for PostgreSQL Flexible Server and a Linux Azure App Service app with a supported Python runtime. Check the selected Azure plans before provisioning.
2. Configure database network access for App Service and use TLS. Apply the schema and approved demo data to the Azure database.
3. Set DATABASE_URL and SECRET_KEY in the App Service environment. Point DATABASE_URL to the Azure PostgreSQL database.
4. Build a ZIP with app.py and requirements.txt at the archive root alongside templates/ and static/. Exclude local credentials and the virtual environment.
5. Enable App Service build automation with **SCM_DO_BUILD_DURING_DEPLOYMENT=true** so Python dependencies install. Deploy the ZIP with the Azure CLI command below, replacing the uppercase placeholders.

       az webapp deploy --resource-group RESOURCE_GROUP --name APP_NAME --src-path dswm.zip

6. Open the App Service URL and verify the same availability save-and-refresh workflow against the Azure database. Submit the live URL, repository link, or source ZIP as required by the rubric.

## Microsoft documentation

- [Azure Repos](https://learn.microsoft.com/azure/devops/repos/get-started/what-is-repos)
- [Python apps on Azure App Service](https://learn.microsoft.com/azure/app-service/quickstart-python)
- [Deploy a ZIP to Azure App Service](https://learn.microsoft.com/azure/app-service/deploy-zip)

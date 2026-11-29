# Do Stuff With Me (DSWM)

Do Stuff With Me helps people find others who share their hobbies and have
overlapping availability. This repository contains the team’s existing project.

## Source code and hosting

- **Local clone.** Edit and test the project on your computer.
- **GitHub.** `Shyeta889/DSWMSO` holds the source code and shared Git history.
- **Netlify.** Builds Deploy Previews from GitHub pull requests and deploys
  the production branch to the live URL.
- **PostgreSQL.** Netlify Database is the planned hosted database. The team
  will confirm the connection and schema setup after reviewing the existing
  backend.

## Development and release workflow

1. Clone `Shyeta889/DSWMSO` and open the local project in your editor.
2. Create a branch from `main` for the change.
3. Edit and test locally, then commit and push the branch to GitHub.
4. Open a pull request into `main`. Use the Netlify Deploy Preview URL
   to test the change with test data.
5. If anything needs fixing, update the same branch and retest the preview
   after Netlify rebuilds it.
6. When the preview passes, merge the pull request into `main`.
   Netlify deploys `main` to the live site.
7. Open the live URL and verify the updated feature.

All application changes go through GitHub. Netlify builds and publishes
the code from GitHub. Store database credentials in environment variables
and keep preview database access separate from production.

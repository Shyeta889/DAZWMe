// Imports the tool used to configure database migrations.
import { defineConfig } from "drizzle-kit";

// Sets the database type and the locations of the schema and migration files.
export default defineConfig({
  // Uses PostgreSQL as the database.
  dialect: "postgresql",

  // Points to the file that defines the database tables.
  schema: "./db/schema.ts",

  // Sets the folder where generated SQL migration files are saved.
  out: "netlify/database/migrations",
});

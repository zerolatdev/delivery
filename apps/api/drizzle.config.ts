import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/platform/db/schemas.ts", "./src/modules/*/infrastructure/persistence/*.schema.ts", "./src/modules/*/schema.ts"],
  out: "./drizzle",
  schemaFilter: ["identity", "coverage", "customers", "legal"],
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});

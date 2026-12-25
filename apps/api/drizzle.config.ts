import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/modules/*/infrastructure/persistence/*.schema.ts", "./src/modules/*/schema.ts", "./src/platform/*/*.schema.ts"],
  out: "./drizzle",
  schemaFilter: ["identity", "catalog", "coverage", "customers", "dispatch", "finance", "legal", "notifications", "orders", "platform"],
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});

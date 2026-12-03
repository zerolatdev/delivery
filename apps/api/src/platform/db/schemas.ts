import { pgSchema } from "drizzle-orm/pg-core";

// Un schema de Postgres por módulo; ningún módulo toca las tablas de otro.
// Cada módulo declara el suyo en modules/<m>/infrastructure/persistence/<m>.schema.ts
// (identity ya lo hace); estos quedan aquí hasta que exista su módulo.
export const coverageSchema = pgSchema("coverage");
export const customersSchema = pgSchema("customers");

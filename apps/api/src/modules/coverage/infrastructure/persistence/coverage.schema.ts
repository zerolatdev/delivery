import { boolean, customType, index, jsonb, numeric, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const coverageSchema = pgSchema("coverage");

// drizzle-kit pone el tipo calificado entre comillas: al generar la migración hay que quitarlas a mano.
/** Solo se lee con funciones PostGIS (ST_Covers, ST_AsGeoJSON); Drizzle nunca decodifica el valor. */
const geographyPolygon = customType<{ data: string }>({ dataType: () => "extensions.geography(Polygon,4326)" });

export const serviceAreas = coverageSchema.table(
  "service_areas",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    boundary: geographyPolygon("boundary").notNull(),
    active: boolean("active").notNull().default(true),
    /** `{ kind, params }`; lo traduce fee-policy.codec.ts. */
    feePolicy: jsonb("fee_policy").notNull(),
    detourFactor: numeric("detour_factor", { precision: 3, scale: 2 }).notNull().default("1.35"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("service_areas_boundary_gist").using("gist", t.boundary)],
);

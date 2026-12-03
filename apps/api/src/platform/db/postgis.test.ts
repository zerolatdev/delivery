import { sql } from "drizzle-orm";
import { pgTable, serial } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "../../../test/test-db.js";
import { GeoPoint } from "../../shared-kernel/index.js";
import type { Db } from "./client.js";
import { geographyPoint, parseEwkbPoint, toEwkt } from "./postgis.js";

const places = pgTable("postgis_probe", { id: serial("id").primaryKey(), location: geographyPoint("location").notNull() });

function point(lat: number, lng: number): GeoPoint {
  const result = GeoPoint.create(lat, lng);
  if (!result.ok) throw new Error("punto inválido");
  return result.value;
}

// Parque central de Zumba.
const zumba = point(-4.8686, -79.1325);

describe("columna geography(Point)", () => {
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await db.execute(sql`create table postgis_probe (id serial primary key, location extensions.geography(Point,4326) not null)`);
  });
  afterAll(() => close());

  it("guarda y lee el mismo punto", async () => {
    const [row] = await db.insert(places).values({ location: zumba }).returning();
    expect(row?.location.equals(zumba)).toBe(true);
  });

  it("escribe longitud primero (PostGIS lo confirma con ST_Y = latitud)", async () => {
    const [row] = await db.insert(places).values({ location: zumba }).returning({ id: places.id });
    const [coords] = (
      await db.execute<{ lat: number; lng: number }>(sql`select extensions.ST_Y(location::extensions.geometry) as lat,
        extensions.ST_X(location::extensions.geometry) as lng from postgis_probe where id = ${row?.id}`)
    ).rows;
    expect(coords).toEqual({ lat: zumba.lat, lng: zumba.lng });
  });
});

describe("EWKB", () => {
  it("lee EWKB big-endian sin SRID", () => {
    const buf = Buffer.alloc(21);
    buf.writeUInt8(0, 0);
    buf.writeUInt32BE(1, 1);
    buf.writeDoubleBE(-79.1325, 5);
    buf.writeDoubleBE(-4.8686, 13);
    expect(parseEwkbPoint(buf.toString("hex")).equals(zumba)).toBe(true);
  });

  it("rechaza una geometría que no es punto", () => {
    expect(() => parseEwkbPoint("0103000020E6100000")).toThrow(/no es un punto/);
  });

  it("formatea EWKT con longitud primero", () => {
    expect(toEwkt(zumba)).toBe("SRID=4326;POINT(-79.1325 -4.8686)");
  });
});

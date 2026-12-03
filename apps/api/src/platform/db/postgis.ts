import { customType } from "drizzle-orm/pg-core";
import { GeoPoint } from "../../shared-kernel/index.js";

// PostGIS vive en el schema `extensions` (0000_base.sql) y el search_path de PGlite es solo `public`:
// el tipo y las funciones PostGIS van siempre calificados con `extensions.`.

/** WKT con SRID que acepta Postgres. Ojo: WKT va longitud primero. */
export function toEwkt(point: GeoPoint): string {
  return `SRID=4326;POINT(${point.lng} ${point.lat})`;
}

/**
 * Lee un punto en EWKB hexadecimal, que es como postgres-js y PGlite devuelven `geography`.
 * Formato: orden de bytes (1) · tipo con bandera SRID (4) · SRID (4) · x=lng (8) · y=lat (8).
 */
export function parseEwkbPoint(hex: string): GeoPoint {
  const bytes = Buffer.from(hex, "hex");
  const littleEndian = bytes.readUInt8(0) === 1;
  const type = littleEndian ? bytes.readUInt32LE(1) : bytes.readUInt32BE(1);
  const hasSrid = (type & 0x20000000) !== 0;
  if ((type & 0xff) !== 1) throw new Error(`EWKB no es un punto (tipo ${type})`);
  const offset = hasSrid ? 9 : 5;
  const read = (at: number) => (littleEndian ? bytes.readDoubleLE(at) : bytes.readDoubleBE(at));
  const result = GeoPoint.create(read(offset + 8), read(offset));
  if (!result.ok) throw new Error("EWKB con coordenadas fuera de rango");
  return result.value;
}

/** Columna `extensions.geography(Point,4326)` mapeada a `GeoPoint`. */
export const geographyPoint = customType<{ data: GeoPoint; driverData: string }>({
  dataType: () => "extensions.geography(Point,4326)",
  toDriver: toEwkt,
  fromDriver: parseEwkbPoint,
});

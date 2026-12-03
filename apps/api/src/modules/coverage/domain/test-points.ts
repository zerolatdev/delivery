import { GeoPoint } from "../../../shared-kernel/index.js";

/** Solo para pruebas. */
export function point(lat: number, lng: number): GeoPoint {
  const result = GeoPoint.create(lat, lng);
  if (!result.ok) throw new Error(`punto inválido ${lat},${lng}`);
  return result.value;
}

/** Parque central de Zumba. */
export const ZUMBA_CENTER = point(-4.8686, -79.1325);

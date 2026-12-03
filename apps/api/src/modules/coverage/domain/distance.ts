import type { GeoPoint } from "../../../shared-kernel/index.js";

const EARTH_RADIUS_METERS = 6_371_008.8;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Distancia en línea recta sobre la esfera (haversine), en metros. */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

/** Estimación por calle: línea recta × factor de desvío del área, redondeada al metro. */
export function roadEstimateMeters(a: GeoPoint, b: GeoPoint, detourFactor: number): number {
  return Math.round(haversineMeters(a, b) * detourFactor);
}

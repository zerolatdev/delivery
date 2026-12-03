import { type DomainError, domainError } from "./domain-error.js";
import { type Result, err, ok } from "./result.js";

export type InvalidCoordinates = DomainError<"INVALID_COORDINATES">;

/** Punto WGS 84 (SRID 4326). Latitud y longitud en grados decimales. */
export class GeoPoint {
  private constructor(
    readonly lat: number,
    readonly lng: number,
  ) {}

  static create(lat: number, lng: number): Result<GeoPoint, InvalidCoordinates> {
    const valid = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    return valid
      ? ok(new GeoPoint(lat, lng))
      : err(domainError("invalid", "INVALID_COORDINATES", "Coordenadas fuera de rango"));
  }

  equals(other: GeoPoint): boolean {
    return this.lat === other.lat && this.lng === other.lng;
  }
}

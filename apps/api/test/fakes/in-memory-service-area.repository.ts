import type { ServiceAreaRepository } from "../../src/modules/coverage/domain/ports/service-area.repository.js";
import type { Boundary, ServiceArea, ServiceAreaWithBoundary } from "../../src/modules/coverage/domain/service-area.js";
import type { GeoPoint } from "../../src/shared-kernel/index.js";

const EPSILON = 1e-12;

/** ¿El punto está sobre el segmento a-b? (plano lat/lng; válido a escala de pueblo). */
function onSegment(p: GeoPoint, a: GeoPoint, b: GeoPoint): boolean {
  const cross = (b.lng - a.lng) * (p.lat - a.lat) - (b.lat - a.lat) * (p.lng - a.lng);
  if (Math.abs(cross) > EPSILON) return false;
  return (
    Math.min(a.lng, b.lng) - EPSILON <= p.lng &&
    p.lng <= Math.max(a.lng, b.lng) + EPSILON &&
    Math.min(a.lat, b.lat) - EPSILON <= p.lat &&
    p.lat <= Math.max(a.lat, b.lat) + EPSILON
  );
}

/** Ray casting con el borde incluido, como ST_Covers. */
function covers(ring: Boundary, p: GeoPoint): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i] as GeoPoint;
    const b = ring[j] as GeoPoint;
    if (onSegment(p, a, b)) return true;
    if (a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng) {
      inside = !inside;
    }
  }
  return inside;
}

/** Fórmula del área de Gauss en grados²: solo sirve para comparar áreas entre sí. */
function planarArea(ring: Boundary): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i] as GeoPoint;
    const b = ring[j] as GeoPoint;
    sum += (b.lng + a.lng) * (b.lat - a.lat);
  }
  return Math.abs(sum / 2);
}

export class InMemoryServiceAreaRepository implements ServiceAreaRepository {
  private readonly rows: (ServiceAreaWithBoundary & { active: boolean })[] = [];

  add(area: ServiceArea, boundary: Boundary, active = true): void {
    this.rows.push({ area, boundary, active });
  }

  async findActiveCovering(point: GeoPoint): Promise<ServiceArea | null> {
    const matches = this.rows.filter((r) => r.active && covers(r.boundary, point));
    matches.sort((x, y) => planarArea(x.boundary) - planarArea(y.boundary));
    return matches[0]?.area ?? null;
  }

  findActiveCoveringMany(points: readonly GeoPoint[]): Promise<(ServiceArea | null)[]> {
    return Promise.all(points.map((p) => this.findActiveCovering(p)));
  }

  async listActive(): Promise<ServiceAreaWithBoundary[]> {
    return this.rows
      .filter((r) => r.active)
      .map(({ area, boundary }) => ({ area, boundary }))
      .sort((x, y) => x.area.name.localeCompare(y.area.name));
  }
}

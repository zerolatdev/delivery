import { eq, sql } from "drizzle-orm";
import { type DbExecutor, toEwkt } from "../../../../platform/db/index.js";
import { GeoPoint } from "../../../../shared-kernel/index.js";
import type { ServiceAreaRepository } from "../../domain/ports/service-area.repository.js";
import { type Boundary, ServiceArea, type ServiceAreaId, type ServiceAreaWithBoundary } from "../../domain/service-area.js";
import { serviceAreas } from "./coverage.schema.js";
import { decodeFeePolicy } from "./fee-policy.codec.js";

const columns = {
  id: serviceAreas.id,
  name: serviceAreas.name,
  feePolicy: serviceAreas.feePolicy,
  detourFactor: serviceAreas.detourFactor,
};
type Row = { id: string; name: string; feePolicy: unknown; detourFactor: string };

const toArea = (row: Row) =>
  new ServiceArea(row.id as ServiceAreaId, row.name, decodeFeePolicy(row.feePolicy), Number(row.detourFactor));

/** EWKT del polígono (anillo exterior, longitud primero). */
export function boundaryToEwkt(boundary: Boundary): string {
  return `SRID=4326;POLYGON((${boundary.map((p) => `${p.lng} ${p.lat}`).join(", ")}))`;
}

function boundaryFromGeoJson(json: string): Boundary {
  const { coordinates } = JSON.parse(json) as { coordinates: [number, number][][] };
  return (coordinates[0] ?? []).map(([lng, lat]) => {
    const point = GeoPoint.create(lat, lng);
    if (!point.ok) throw new Error("Polígono con coordenadas fuera de rango");
    return point.value;
  });
}

export class DrizzleServiceAreaRepository implements ServiceAreaRepository {
  constructor(private readonly executor: DbExecutor) {}

  async findActiveCovering(point: GeoPoint): Promise<ServiceArea | null> {
    const [row] = await this.executor
      .get()
      .select(columns)
      .from(serviceAreas)
      .where(
        sql`${serviceAreas.active} and extensions.ST_Covers(${serviceAreas.boundary}, extensions.ST_GeogFromText(${toEwkt(point)}))`,
      )
      .orderBy(sql`extensions.ST_Area(${serviceAreas.boundary})`)
      .limit(1);
    return row ? toArea(row) : null;
  }

  async findActiveCoveringMany(points: readonly GeoPoint[]): Promise<(ServiceArea | null)[]> {
    if (points.length === 0) return [];
    const values = sql.join(points.map((p, i) => sql`(${i}::int, ${toEwkt(p)}::text)`), sql`, `);
    const idx = sql<number>`p.idx`;
    const rows = await this.executor
      .get()
      .selectDistinctOn([idx], { idx, ...columns })
      .from(sql`(values ${values}) as p(idx, ewkt)`)
      .innerJoin(
        serviceAreas,
        sql`${serviceAreas.active} and extensions.ST_Covers(${serviceAreas.boundary}, extensions.ST_GeogFromText(p.ewkt))`,
      )
      .orderBy(idx, sql`extensions.ST_Area(${serviceAreas.boundary})`);
    const byIndex = new Map(rows.map((row) => [row.idx, toArea(row)]));
    return points.map((_, i) => byIndex.get(i) ?? null);
  }

  async listActive(): Promise<ServiceAreaWithBoundary[]> {
    const rows = await this.executor
      .get()
      .select({ ...columns, geoJson: sql<string>`extensions.ST_AsGeoJSON(${serviceAreas.boundary})` })
      .from(serviceAreas)
      .where(eq(serviceAreas.active, true))
      .orderBy(serviceAreas.name);
    return rows.map((row) => ({ area: toArea(row), boundary: boundaryFromGeoJson(row.geoJson) }));
  }
}

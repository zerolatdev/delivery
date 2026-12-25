import { v7 as uuidv7 } from "uuid";
import { beforeAll, describe, expect, it } from "vitest";
import type { DeliveryFeePolicy } from "../../src/modules/coverage/domain/delivery-fee/delivery-fee-policy.js";
import { DistanceBandsPolicy } from "../../src/modules/coverage/domain/delivery-fee/distance-bands.policy.js";
import { FlatFeePolicy } from "../../src/modules/coverage/domain/delivery-fee/flat-fee.policy.js";
import type { ServiceAreaRepository } from "../../src/modules/coverage/domain/ports/service-area.repository.js";
import { type Boundary, ServiceArea, type ServiceAreaId } from "../../src/modules/coverage/domain/service-area.js";
import { GeoPoint } from "../../src/shared-kernel/index.js";

export interface ServiceAreaRepositoryHarness {
  readonly repository: ServiceAreaRepository;
  add(area: ServiceArea, boundary: Boundary, active?: boolean): Promise<void>;
}

function point(lat: number, lng: number): GeoPoint {
  const result = GeoPoint.create(lat, lng);
  if (!result.ok) throw new Error("punto inválido");
  return result.value;
}

/** Cuadrado cerrado con esquina suroeste (lat, lng) y lado `size` grados. */
function square(lat: number, lng: number, size: number): Boundary {
  return [point(lat, lng), point(lat, lng + size), point(lat + size, lng + size), point(lat + size, lng), point(lat, lng)];
}

const area = (name: string, policy: DeliveryFeePolicy = new FlatFeePolicy(100), detour = 1.35) =>
  new ServiceArea(uuidv7() as ServiceAreaId, name, policy, detour);

// Cada prueba usa su propia región (lejos de la semilla de Zumba) para no depender del orden.
export function serviceAreaRepositoryContract(name: string, setup: () => Promise<ServiceAreaRepositoryHarness>): void {
  describe(`${name} cumple el contrato de ServiceAreaRepository`, () => {
    let h: ServiceAreaRepositoryHarness;
    beforeAll(async () => {
      h = await setup();
    });

    it("encuentra el área que cubre un punto interior, con su tarifa y desvío", async () => {
      const policy = new DistanceBandsPolicy([{ upToMeters: 1000, feeCents: 100 }], 25);
      const inside = area("Interior", policy, 1.5);
      await h.add(inside, square(1, 1, 0.02));
      const found = await h.repository.findActiveCovering(point(1.01, 1.01));
      expect(found?.id).toBe(inside.id);
      expect(found?.detourFactor).toBe(1.5);
      expect(found?.feePolicy).toEqual(policy);
    });

    it("devuelve null fuera de toda área", async () => {
      await h.add(area("Lejana"), square(2, 2, 0.02));
      expect(await h.repository.findActiveCovering(point(2.03, 2.01))).toBeNull();
    });

    it("incluye el borde (punto sobre un lado meridiano)", async () => {
      const edge = area("Borde");
      await h.add(edge, square(3, 3, 0.02));
      expect((await h.repository.findActiveCovering(point(3.01, 3)))?.id).toBe(edge.id);
    });

    it("ignora áreas inactivas", async () => {
      await h.add(area("Inactiva"), square(4, 4, 0.02), false);
      expect(await h.repository.findActiveCovering(point(4.01, 4.01))).toBeNull();
    });

    it("con áreas solapadas elige la más chica", async () => {
      const big = area("Grande");
      const small = area("Chica");
      await h.add(big, square(5, 5, 0.1));
      await h.add(small, square(5.01, 5.01, 0.02));
      expect((await h.repository.findActiveCovering(point(5.02, 5.02)))?.id).toBe(small.id);
      expect((await h.repository.findActiveCovering(point(5.08, 5.08)))?.id).toBe(big.id);
    });

    it("resuelve varios puntos a la vez, en orden, con las mismas reglas que uno solo", async () => {
      const big = area("Lote grande");
      const small = area("Lote chica");
      await h.add(big, square(8, 8, 0.1));
      await h.add(small, square(8.01, 8.01, 0.02));
      await h.add(area("Lote inactiva"), square(9, 9, 0.02), false);
      const points = [point(8.08, 8.08), point(9.01, 9.01), point(8.02, 8.02), point(8.08, 8.08)];
      const found = await h.repository.findActiveCoveringMany(points);
      expect(found.map((a) => a?.id ?? null)).toEqual([big.id, null, small.id, big.id]);
      expect(await h.repository.findActiveCoveringMany([])).toEqual([]);
    });

    it("lista las activas con su polígono y omite las inactivas", async () => {
      const listed = area("Listada");
      const boundary = square(6, 6, 0.02);
      await h.add(listed, boundary);
      await h.add(area("Oculta"), square(7, 7, 0.02), false);
      const all = await h.repository.listActive();
      const found = all.find((x) => x.area.id === listed.id);
      expect(found?.boundary.map((p) => [p.lat, p.lng])).toEqual(boundary.map((p) => [p.lat, p.lng]));
      expect(all.some((x) => x.area.name === "Oculta")).toBe(false);
    });
  });
}

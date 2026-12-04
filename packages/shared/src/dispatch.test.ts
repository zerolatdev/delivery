import { describe, expect, it } from "vitest";
import { availableDeliverySchema, courierAvailabilityResponseSchema, releaseDeliveryRequestSchema } from "./dispatch";

const delivery = {
  id: "0193a6f4-6b1e-7c2d-9e3f-1a2b3c4d5e6f",
  merchantName: "Asadero El Cerro",
  pickup: { lat: -4.8686, lng: -79.1325 },
  dropoffNeighborhood: "Barrio Central",
  distanceMeters: 850,
  cashToCollect: { cents: 1250, currency: "USD" },
  openedAt: "2026-12-04T15:00:00.000Z",
};

describe("contratos de dispatch", () => {
  it("una entrega disponible no lleva la dirección exacta del cliente", () => {
    const parsed = availableDeliverySchema.parse({ ...delivery, dropoff: { reference: "casa verde" } });
    expect(parsed).not.toHaveProperty("dropoff");
  });

  it("acepta una entrega disponible válida", () => {
    expect(availableDeliverySchema.safeParse(delivery).success).toBe(true);
  });

  it("rechaza distancias negativas o con decimales", () => {
    expect(availableDeliverySchema.safeParse({ ...delivery, distanceMeters: -1 }).success).toBe(false);
    expect(availableDeliverySchema.safeParse({ ...delivery, distanceMeters: 1.5 }).success).toBe(false);
  });

  it("fuera de turno, onlineSince es null", () => {
    expect(courierAvailabilityResponseSchema.safeParse({ online: false, onlineSince: null }).success).toBe(true);
  });

  it("liberar exige un motivo conocido; la nota es opcional pero no vacía", () => {
    expect(releaseDeliveryRequestSchema.safeParse({ reasonCode: "EMERGENCY" }).success).toBe(true);
    expect(releaseDeliveryRequestSchema.safeParse({ reasonCode: "CANSADO" }).success).toBe(false);
    expect(releaseDeliveryRequestSchema.safeParse({ reasonCode: "OTHER", note: "  " }).success).toBe(false);
  });
});

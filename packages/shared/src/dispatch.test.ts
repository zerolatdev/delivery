import { describe, expect, it } from "vitest";
import { availableDeliverySchema, courierAvailabilityResponseSchema, positionBatchRequestSchema, releaseDeliveryRequestSchema } from "./dispatch";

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

  it("sin monto para el comercio (entrega antigua o copia guardada en el teléfono) queda en null", () => {
    expect(availableDeliverySchema.parse(delivery).merchantPayout).toBeNull();
    const merchantPayout = { cents: 1080, currency: "USD" };
    expect(availableDeliverySchema.parse({ ...delivery, merchantPayout }).merchantPayout).toEqual(merchantPayout);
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

  it("un lote de posiciones lleva de 1 a 50 lecturas con coordenadas válidas", () => {
    const fix = { lat: -4.8686, lng: -79.1325, accuracyM: 12, recordedAt: "2026-12-04T15:00:00.000Z" };
    expect(positionBatchRequestSchema.safeParse({ fixes: [fix] }).success).toBe(true);
    expect(positionBatchRequestSchema.safeParse({ fixes: [] }).success).toBe(false);
    expect(positionBatchRequestSchema.safeParse({ fixes: Array(51).fill(fix) }).success).toBe(false);
    expect(positionBatchRequestSchema.safeParse({ fixes: [{ ...fix, lat: 91 }] }).success).toBe(false);
  });
});

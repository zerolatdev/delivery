import { describe, expect, it } from "vitest";
import { deliveryQuoteRequestSchema, deliveryQuoteResponseSchema, geoPointSchema, serviceAreaSchema } from "./coverage";

const zumba = { lat: -4.8686, lng: -79.1325 };

describe("geoPointSchema", () => {
  it("acepta un punto válido", () => {
    expect(geoPointSchema.parse(zumba)).toEqual(zumba);
  });
  it.each([
    { lat: 91, lng: 0 },
    { lat: 0, lng: -181 },
    { lat: "-4.8", lng: 0 },
  ])("rechaza %j", (point) => {
    expect(geoPointSchema.safeParse(point).success).toBe(false);
  });
});

describe("deliveryQuoteRequestSchema", () => {
  it("exige origen y destino válidos", () => {
    expect(deliveryQuoteRequestSchema.safeParse({ pickup: zumba, dropoff: zumba }).success).toBe(true);
    expect(deliveryQuoteRequestSchema.safeParse({ pickup: zumba, dropoff: { lat: 100, lng: 0 } }).success).toBe(false);
  });
});

describe("deliveryQuoteResponseSchema", () => {
  const quote = { feeCents: 150, distanceMeters: 1234, serviceAreaId: "0195f0a0-0000-7000-8000-000000000001" };
  it("acepta una cotización válida", () => {
    expect(deliveryQuoteResponseSchema.parse(quote)).toEqual(quote);
  });
  it.each([1.5, -25])("rechaza feeCents %d", (feeCents) => {
    expect(deliveryQuoteResponseSchema.safeParse({ ...quote, feeCents }).success).toBe(false);
  });
});

describe("serviceAreaSchema", () => {
  const ring = [
    [-79.14, -4.88],
    [-79.12, -4.88],
    [-79.12, -4.86],
    [-79.14, -4.88],
  ];
  const area = { id: "0195f0a0-0000-7000-8000-000000000001", name: "Zumba", boundary: { type: "Polygon", coordinates: [ring] } };
  it("acepta un polígono cerrado", () => {
    expect(serviceAreaSchema.safeParse(area).success).toBe(true);
  });
  it("rechaza un anillo abierto", () => {
    const open = [...ring.slice(0, 3), [-79.13, -4.87]];
    expect(serviceAreaSchema.safeParse({ ...area, boundary: { type: "Polygon", coordinates: [open] } }).success).toBe(false);
  });
});

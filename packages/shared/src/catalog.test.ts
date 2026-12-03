import { describe, expect, it } from "vitest";
import {
  setScheduleRequestSchema,
  storeListQuerySchema,
  upsertProductRequestSchema,
  upsertStoreRequestSchema,
} from "./catalog";
import { moneySchema } from "./money";

const id = (n: number) => `0190f000-0000-7000-8000-00000000000${n}`;

describe("moneySchema", () => {
  it("acepta centavos enteros en USD", () => {
    expect(moneySchema.parse({ cents: 250, currency: "USD" })).toEqual({ cents: 250, currency: "USD" });
  });
  it.each([{ cents: 2.5, currency: "USD" }, { cents: -1, currency: "USD" }, { cents: 1, currency: "EUR" }])(
    "rechaza %o",
    (value) => expect(moneySchema.safeParse(value).success).toBe(false),
  );
});

describe("upsertStoreRequestSchema", () => {
  const store = {
    name: "Asadero El Zumbeño",
    description: null,
    location: { lat: -4.8686, lng: -79.1325 },
    prepTimeMinutes: 20,
    minimumOrderCents: null,
  };
  it("acepta un comercio sin pedido mínimo", () => expect(upsertStoreRequestSchema.parse(store)).toEqual(store));
  it("rechaza un tiempo de preparación fuera de rango", () => {
    expect(upsertStoreRequestSchema.safeParse({ ...store, prepTimeMinutes: 2 }).success).toBe(false);
  });
});

describe("setScheduleRequestSchema", () => {
  it("acepta franjas que cruzan la medianoche", () => {
    const slots = [{ weekday: 5, opensAt: "18:00", closesAt: "02:00" }];
    expect(setScheduleRequestSchema.parse({ slots })).toEqual({ slots });
  });
  it.each([
    [{ weekday: 7, opensAt: "08:00", closesAt: "12:00" }],
    [{ weekday: 1, opensAt: "8:00", closesAt: "12:00" }],
    [{ weekday: 1, opensAt: "08:00", closesAt: "24:00" }],
  ])("rechaza %o", (slot) => expect(setScheduleRequestSchema.safeParse({ slots: [slot] }).success).toBe(false));
});

describe("upsertProductRequestSchema", () => {
  const group = {
    id: id(2),
    name: "Tamaño",
    minSelect: 1,
    maxSelect: 1,
    options: [{ id: id(3), name: "Grande", priceDeltaCents: 100, available: true }],
  };
  const product = {
    categoryId: id(1),
    name: "Seco de chivo",
    description: "Con arroz y maduro",
    priceCents: 450,
    attributes: { spicyLevel: 1 },
    sortOrder: 0,
    optionGroups: [group],
  };
  it("acepta un producto con grupos de opciones", () => {
    expect(upsertProductRequestSchema.parse(product)).toEqual(product);
  });
  it.each([
    ["mínimo mayor que máximo", { minSelect: 2, maxSelect: 1 }],
    ["máximo mayor que el número de opciones", { minSelect: 0, maxSelect: 2 }],
  ])("rechaza un grupo con %s", (_, change) => {
    const optionGroups = [{ ...group, ...change }];
    expect(upsertProductRequestSchema.safeParse({ ...product, optionGroups }).success).toBe(false);
  });
  it("rechaza precios con decimales", () => {
    expect(upsertProductRequestSchema.safeParse({ ...product, priceCents: 4.5 }).success).toBe(false);
  });
});

describe("storeListQuerySchema", () => {
  it("convierte la query string a números", () => {
    expect(storeListQuerySchema.parse({ lat: "-4.8686", lng: "-79.1325" })).toEqual({ lat: -4.8686, lng: -79.1325 });
  });
});

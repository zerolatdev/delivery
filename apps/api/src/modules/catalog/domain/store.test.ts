import { describe, expect, it } from "vitest";
import { type AccountId, GeoPoint, Money } from "../../../shared-kernel/index.js";
import {
  createStore,
  pauseStore,
  publishStore,
  resumeStore,
  setStoreSchedule,
  type Store,
  type StoreId,
  type StoreProfile,
  storeAvailability,
  updateStoreProfile,
} from "./store.js";
import { WeeklySchedule } from "./weekly-schedule.js";

const unwrap = <T>(r: { ok: true; value: T } | { ok: false; error: { message: string } }): T => {
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const profile: StoreProfile = {
  name: "  Asadero   El Zumbeño ",
  description: "  ",
  location: unwrap(GeoPoint.create(-4.8686, -79.1325)),
  prepTimeMinutes: 20,
  minimumOrder: unwrap(Money.fromCents(300)),
};
const lunch = unwrap(WeeklySchedule.create([{ weekday: 1, opensAt: "11:00", closesAt: "15:00" }]));
const ec = (day: number, hhmm: string) => new Date(`2026-12-${String(day).padStart(2, "0")}T${hhmm}:00-05:00`);

const draft = (): Store =>
  unwrap(
    createStore({
      id: "0190f000-0000-7000-8000-000000000001" as StoreId,
      ownerAccountId: "0190f000-0000-4000-8000-000000000002" as AccountId,
      vertical: "restaurant",
      profile,
      schedule: WeeklySchedule.EMPTY,
    }),
  );
const active = () => unwrap(publishStore(setStoreSchedule(draft(), lunch)));

describe("Store", () => {
  it("nace en borrador con el perfil normalizado", () => {
    expect(draft()).toMatchObject({ status: "draft", name: "Asadero El Zumbeño", description: null });
  });

  it.each([
    ["nombre corto", { name: "A" }],
    ["preparación fuera de rango", { prepTimeMinutes: 200 }],
    ["descripción larga", { description: "x".repeat(301) }],
  ])("rechaza %s", (_, change) => {
    const result = updateStoreProfile(draft(), { ...profile, ...change });
    expect(!result.ok && result.error.code).toBe("INVALID_STORE");
  });

  it("no se publica sin horario; con horario queda activo", () => {
    const result = publishStore(draft());
    expect(!result.ok && result.error.code).toBe("STORE_NOT_PUBLISHABLE");
    expect(active().status).toBe("active");
  });

  it("un comercio suspendido no se puede publicar", () => {
    const result = publishStore({ ...active(), status: "suspended" });
    expect(!result.ok && result.error.code).toBe("STORE_SUSPENDED");
  });

  it("en borrador nunca está abierto", () => {
    expect(storeAvailability(setStoreSchedule(draft(), lunch), ec(7, "12:00"))).toEqual({
      isOpen: false,
      reason: "inactive",
      nextOpensAt: null,
    });
  });

  it("activo: abierto en su franja; cerrado fuera, con la próxima apertura", () => {
    expect(storeAvailability(active(), ec(7, "12:00")).isOpen).toBe(true);
    expect(storeAvailability(active(), ec(7, "16:00"))).toEqual({ isOpen: false, reason: "closed", nextOpensAt: ec(14, "11:00") });
  });

  it("la pausa cierra hasta que vence, y reanudar la quita", () => {
    const paused = unwrap(pauseStore(active(), ec(7, "12:00"), 30));
    expect(storeAvailability(paused, ec(7, "12:10"))).toEqual({ isOpen: false, reason: "paused", nextOpensAt: ec(7, "12:30") });
    expect(storeAvailability(paused, ec(7, "12:30")).isOpen).toBe(true);
    expect(storeAvailability(resumeStore(paused), ec(7, "12:10")).isOpen).toBe(true);
  });

  it("si la pausa vence fuera del horario, la próxima apertura es la siguiente franja", () => {
    const paused = unwrap(pauseStore(active(), ec(7, "14:50"), 30));
    expect(storeAvailability(paused, ec(7, "14:55")).nextOpensAt).toEqual(ec(14, "11:00"));
  });

  it("rechaza pausas fuera de rango", () => {
    expect(pauseStore(active(), ec(7, "12:00"), 2).ok).toBe(false);
    expect(pauseStore(active(), ec(7, "12:00"), 24 * 60 + 1).ok).toBe(false);
  });
});

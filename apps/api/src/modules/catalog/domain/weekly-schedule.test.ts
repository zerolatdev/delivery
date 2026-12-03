import { describe, expect, it } from "vitest";
import { type ScheduleSlot, WeeklySchedule } from "./weekly-schedule.js";

const schedule = (...slots: ScheduleSlot[]) => {
  const result = WeeklySchedule.create(slots);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
/** Hora local de Ecuador (UTC−5). 2026-12-07 es lunes. */
const ec = (day: number, hhmm: string) => new Date(`2026-12-${String(day).padStart(2, "0")}T${hhmm}:00-05:00`);

describe("WeeklySchedule", () => {
  const weekdays = schedule(
    { weekday: 1, opensAt: "11:00", closesAt: "15:00" },
    { weekday: 1, opensAt: "18:00", closesAt: "22:00" },
  );

  it.each([
    ["lunes 11:00 (borde de apertura)", ec(7, "11:00"), true],
    ["lunes 14:59", ec(7, "14:59"), true],
    ["lunes 15:00 (borde de cierre)", ec(7, "15:00"), false],
    ["lunes 16:00 (entre franjas)", ec(7, "16:00"), false],
    ["martes 12:00", ec(8, "12:00"), false],
  ])("%s → abierto=%s", (_, instant, open) => {
    expect(weekdays.isOpenAt(instant)).toBe(open);
  });

  it("usa la hora de Ecuador, no la UTC", () => {
    // Lunes 21:30 en Zumba = martes 02:30 UTC.
    expect(weekdays.isOpenAt(new Date("2026-12-08T02:30:00Z"))).toBe(true);
  });

  it("una franja que cruza la medianoche sigue abierta el día siguiente", () => {
    const night = schedule({ weekday: 5, opensAt: "18:00", closesAt: "02:00" });
    expect(night.isOpenAt(ec(11, "23:59"))).toBe(true);
    expect(night.isOpenAt(ec(12, "01:30"))).toBe(true);
    expect(night.isOpenAt(ec(12, "02:00"))).toBe(false);
  });

  it("la franja del sábado que cruza la medianoche abre el domingo de madrugada", () => {
    const saturday = schedule({ weekday: 6, opensAt: "20:00", closesAt: "03:00" });
    expect(saturday.isOpenAt(ec(13, "02:00"))).toBe(true);
  });

  it("calcula la próxima apertura", () => {
    expect(weekdays.nextOpeningAfter(ec(7, "16:00"))).toEqual(ec(7, "18:00"));
    expect(weekdays.nextOpeningAfter(ec(7, "22:30"))).toEqual(ec(14, "11:00"));
    expect(weekdays.nextOpeningAfter(ec(7, "11:00"))).toEqual(ec(7, "18:00"));
    expect(WeeklySchedule.EMPTY.nextOpeningAfter(ec(7, "11:00"))).toBeNull();
  });

  it.each<[string, ScheduleSlot[]]>([
    ["franjas solapadas", [{ weekday: 1, opensAt: "11:00", closesAt: "15:00" }, { weekday: 1, opensAt: "14:00", closesAt: "16:00" }]],
    ["sábado nocturno contra domingo temprano", [{ weekday: 6, opensAt: "20:00", closesAt: "03:00" }, { weekday: 0, opensAt: "01:00", closesAt: "05:00" }]],
    ["apertura igual al cierre", [{ weekday: 1, opensAt: "10:00", closesAt: "10:00" }]],
    ["día fuera de rango", [{ weekday: 7, opensAt: "10:00", closesAt: "12:00" }]],
    ["hora mal escrita", [{ weekday: 1, opensAt: "9:00", closesAt: "12:00" }]],
  ])("rechaza %s", (_, slots) => {
    const result = WeeklySchedule.create(slots);
    expect(!result.ok && result.error.code).toBe("INVALID_SCHEDULE");
  });

  it("acepta franjas contiguas y las ordena", () => {
    const s = schedule({ weekday: 2, opensAt: "15:00", closesAt: "18:00" }, { weekday: 2, opensAt: "11:00", closesAt: "15:00" });
    expect(s.slots.map((slot) => slot.opensAt)).toEqual(["11:00", "15:00"]);
  });
});

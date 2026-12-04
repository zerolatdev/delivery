import { type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";

export type InvalidSchedule = DomainError<"INVALID_SCHEDULE">;

/** 0 = domingo … 6 = sábado. Horas `HH:mm` locales. */
export interface ScheduleSlot {
  readonly weekday: number;
  readonly opensAt: string;
  readonly closesAt: string;
}

// Ecuador continental es UTC−5 todo el año (sin horario de verano): no hace falta librería de zonas.
const OFFSET_MS = -5 * 60 * 60_000;
const DAY = 24 * 60;
const WEEK = 7 * DAY;
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

const invalid = (message: string): InvalidSchedule => domainError("invalid", "INVALID_SCHEDULE", message);
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Franja como intervalo [inicio, fin) en minutos desde el domingo 00:00; `fin` puede pasar de WEEK. */
function interval(slot: ScheduleSlot): [number, number] {
  const start = slot.weekday * DAY + minutes(slot.opensAt);
  const length = (minutes(slot.closesAt) - minutes(slot.opensAt) + DAY) % DAY;
  return [start, start + length];
}

/** Horario semanal en hora de Ecuador. Las franjas pueden cruzar la medianoche; no pueden solaparse. */
export class WeeklySchedule {
  static readonly EMPTY = new WeeklySchedule([]);

  private constructor(readonly slots: readonly ScheduleSlot[]) {}

  static create(slots: readonly ScheduleSlot[]): Result<WeeklySchedule, InvalidSchedule> {
    for (const s of slots) {
      if (!Number.isInteger(s.weekday) || s.weekday < 0 || s.weekday > 6) return err(invalid("Día fuera de rango"));
      if (!HHMM.test(s.opensAt) || !HHMM.test(s.closesAt)) return err(invalid("Hora con formato HH:mm"));
      if (s.opensAt === s.closesAt) return err(invalid("Una franja no puede abrir y cerrar a la misma hora"));
    }
    // Una franja del sábado que cruza la medianoche se solapa con las del domingo: se compara también desplazada una semana.
    const intervals = slots.map(interval).flatMap(([a, b]) => [[a, b], [a + WEEK, b + WEEK]]).sort((x, y) => x[0]! - y[0]!);
    for (let i = 1; i < intervals.length; i++) {
      if (intervals[i]![0]! < intervals[i - 1]![1]!) return err(invalid("Las franjas se solapan"));
    }
    const sorted = [...slots].sort((a, b) => interval(a)[0] - interval(b)[0]);
    return ok(new WeeklySchedule(sorted.map(({ weekday, opensAt, closesAt }) => ({ weekday, opensAt, closesAt }))));
  }

  isEmpty(): boolean {
    return this.slots.length === 0;
  }

  isOpenAt(instant: Date): boolean {
    const now = WeeklySchedule.minuteOfWeek(instant);
    return this.slots.some((slot) => {
      const [start, end] = interval(slot);
      return (now >= start && now < end) || (now + WEEK >= start && now + WEEK < end);
    });
  }

  /** Próxima apertura estrictamente posterior a `instant`; `null` si no hay franjas. */
  nextOpeningAfter(instant: Date): Date | null {
    if (this.isEmpty()) return null;
    const now = WeeklySchedule.minuteOfWeek(instant);
    const ahead = this.slots
      .map((slot) => (interval(slot)[0] - now + WEEK) % WEEK || WEEK)
      .reduce((a, b) => Math.min(a, b));
    const startOfMinute = instant.getTime() - (instant.getTime() % 60_000);
    return new Date(startOfMinute + ahead * 60_000);
  }

  private static minuteOfWeek(instant: Date): number {
    const local = new Date(instant.getTime() + OFFSET_MS);
    return local.getUTCDay() * DAY + local.getUTCHours() * 60 + local.getUTCMinutes();
  }
}

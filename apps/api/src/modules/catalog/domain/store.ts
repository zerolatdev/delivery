import type { StoreStatus, Vertical } from "@delivery/shared";
import {
  type AccountId,
  type Brand,
  type DomainError,
  domainError,
  err,
  type GeoPoint,
  type Money,
  ok,
  type Result,
} from "../../../shared-kernel/index.js";
import type { WeeklySchedule } from "./weekly-schedule.js";

export type StoreId = Brand<string, "StoreId">;

export type InvalidStore = DomainError<"INVALID_STORE">;
export type StoreNotPublishable = DomainError<"STORE_NOT_PUBLISHABLE">;
export type StoreSuspended = DomainError<"STORE_SUSPENDED">;
export type StoreNotFound = DomainError<"STORE_NOT_FOUND">;

export const storeNotFound = (): StoreNotFound => domainError("not_found", "STORE_NOT_FOUND", "Comercio no encontrado");

export interface StoreProfile {
  readonly name: string;
  readonly description: string | null;
  readonly location: GeoPoint;
  readonly prepTimeMinutes: number;
  readonly minimumOrder: Money | null;
}

/** Un comercio por cuenta merchant en el MVP. Nace en borrador; se publica cuando tiene horario. */
export interface Store extends StoreProfile {
  readonly id: StoreId;
  readonly ownerAccountId: AccountId;
  readonly vertical: Vertical;
  readonly status: StoreStatus;
  readonly schedule: WeeklySchedule;
  readonly pausedUntil: Date | null;
}

/** Por qué no recibe pedidos ahora. */
export type ClosedReason = "inactive" | "paused" | "closed";
export interface StoreAvailability {
  readonly isOpen: boolean;
  readonly reason: ClosedReason | null;
  readonly nextOpensAt: Date | null;
}

const MAX_PAUSE_MINUTES = 24 * 60;
const invalid = (message: string): InvalidStore => domainError("invalid", "INVALID_STORE", message);
const clean = (raw: string) => raw.trim().replace(/\s+/g, " ");

function validateProfile(profile: StoreProfile): Result<StoreProfile, InvalidStore> {
  const name = clean(profile.name);
  if (name.length < 2 || name.length > 80) return err(invalid("Nombre: 2-80 caracteres"));
  const description = profile.description == null ? "" : clean(profile.description);
  if (description.length > 300) return err(invalid("Descripción: hasta 300 caracteres"));
  const prep = profile.prepTimeMinutes;
  if (!Number.isInteger(prep) || prep < 5 || prep > 180) return err(invalid("Preparación: 5-180 minutos"));
  return ok({ ...profile, name, description: description || null });
}

export function createStore(input: {
  id: StoreId;
  ownerAccountId: AccountId;
  vertical: Vertical;
  profile: StoreProfile;
  schedule: WeeklySchedule;
}): Result<Store, InvalidStore> {
  const profile = validateProfile(input.profile);
  if (!profile.ok) return profile;
  return ok({
    ...profile.value,
    id: input.id,
    ownerAccountId: input.ownerAccountId,
    vertical: input.vertical,
    status: "draft",
    schedule: input.schedule,
    pausedUntil: null,
  });
}

export function updateStoreProfile(store: Store, profile: StoreProfile): Result<Store, InvalidStore> {
  const valid = validateProfile(profile);
  return valid.ok ? ok({ ...store, ...valid.value }) : valid;
}

export const setStoreSchedule = (store: Store, schedule: WeeklySchedule): Store => ({ ...store, schedule });

/** Visible para clientes. Exige horario: un comercio sin franjas nunca abriría. Idempotente. */
export function publishStore(store: Store): Result<Store, StoreNotPublishable | StoreSuspended> {
  if (store.status === "suspended") return err(domainError("rule_violation", "STORE_SUSPENDED", "Comercio suspendido"));
  if (store.schedule.isEmpty()) {
    return err(domainError("rule_violation", "STORE_NOT_PUBLISHABLE", "Configura el horario antes de publicar"));
  }
  return ok({ ...store, status: "active" });
}

/** Pausa temporal («cocina saturada»): no recibe pedidos hasta `now + minutes`. */
export function pauseStore(store: Store, now: Date, minutes: number): Result<Store, InvalidStore> {
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > MAX_PAUSE_MINUTES) {
    return err(invalid(`Pausa: 5-${MAX_PAUSE_MINUTES} minutos`));
  }
  return ok({ ...store, pausedUntil: new Date(now.getTime() + minutes * 60_000) });
}

export const resumeStore = (store: Store): Store => ({ ...store, pausedUntil: null });

export function storeAvailability(store: Store, now: Date): StoreAvailability {
  if (store.status !== "active") return { isOpen: false, reason: "inactive", nextOpensAt: null };
  const paused = store.pausedUntil !== null && store.pausedUntil > now;
  if (!paused && store.schedule.isOpenAt(now)) return { isOpen: true, reason: null, nextOpensAt: null };
  const from = paused ? store.pausedUntil! : now;
  // Al terminar la pausa puede estar ya dentro de una franja: abre en ese momento.
  const nextOpensAt = paused && store.schedule.isOpenAt(from) ? from : store.schedule.nextOpeningAfter(from);
  return { isOpen: false, reason: paused ? "paused" : "closed", nextOpensAt };
}

/** Turnos del repartidor (`availability_sessions`): un turno abierto como máximo por repartidor. */
export interface AvailabilityRepository {
  /** Inicio del turno abierto, o null si está fuera de turno. */
  openSince(courierId: string): Promise<Date | null>;
  /** Abre un turno si no hay uno abierto (idempotente) y devuelve su inicio. */
  open(courierId: string, now: Date): Promise<Date>;
  /** Cierra el turno abierto, si hay. */
  close(courierId: string, now: Date): Promise<void>;
  /** En turno y sin entrega en curso (capacidad 1). */
  availableCourierIds(): Promise<string[]>;
}

export const AVAILABILITY_REPOSITORY = Symbol("AVAILABILITY_REPOSITORY");

/** Resuelve audiencias que dependen del estado de otros módulos. */
export interface RecipientDirectory {
  /** Repartidores en turno y sin entrega en curso. */
  availableCouriers(): Promise<string[]>;
}

export const RECIPIENT_DIRECTORY = Symbol("RECIPIENT_DIRECTORY");

/** Fachada de dispatch para otros módulos. */
export interface DispatchApi {
  /** Repartidores en turno y sin entrega en curso: a quiénes avisar de una entrega nueva. */
  availableCourierIds(): Promise<string[]>;
}

export const DISPATCH_API = Symbol("DISPATCH_API");

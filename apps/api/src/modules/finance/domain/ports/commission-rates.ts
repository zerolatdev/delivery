export interface CommissionRates {
  /** Tasa vigente en puntos básicos: la propia del comercio o, si no tiene, la general. Lanza si no hay ninguna. */
  bpsFor(storeId: string, at: Date): Promise<number>;
}

export const COMMISSION_RATES = Symbol("COMMISSION_RATES");

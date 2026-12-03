import type { GeoFix, LocationPermission, LocationProvider } from "./location-provider";

/** Para pruebas y previews: permiso y lectura configurables. */
export class FakeLocationProvider implements LocationProvider {
  constructor(
    public permission: LocationPermission = "undetermined",
    public fix: GeoFix | null = null,
    /** Lo que responde el diálogo del sistema al pedir permiso. */
    public answer: LocationPermission = "granted",
  ) {}

  async foregroundPermission(): Promise<LocationPermission> {
    return this.permission;
  }

  async requestForeground(): Promise<LocationPermission> {
    if (this.permission === "undetermined") this.permission = this.answer;
    return this.permission;
  }

  async currentFix(): Promise<GeoFix | null> {
    return this.permission === "granted" ? this.fix : null;
  }
}

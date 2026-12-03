import type { ServiceAreaRepository } from "../../domain/ports/service-area.repository.js";
import type { ServiceAreaWithBoundary } from "../../domain/service-area.js";

/** Áreas activas con su polígono, para dibujarlas en el mapa. */
export class ListServiceAreas {
  constructor(private readonly areas: ServiceAreaRepository) {}

  execute(): Promise<ServiceAreaWithBoundary[]> {
    return this.areas.listActive();
  }
}

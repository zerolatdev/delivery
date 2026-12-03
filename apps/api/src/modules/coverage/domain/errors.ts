import { type DomainError, domainError } from "../../../shared-kernel/index.js";

export type OutsideServiceArea = DomainError<"OUTSIDE_SERVICE_AREA">;
export type TooFar = DomainError<"TOO_FAR">;
export type CoverageError = OutsideServiceArea | TooFar;

export const outsideServiceArea = (): OutsideServiceArea =>
  domainError("rule_violation", "OUTSIDE_SERVICE_AREA", "El punto está fuera de las zonas atendidas");
export const tooFar = (): TooFar => domainError("rule_violation", "TOO_FAR", "La distancia supera el máximo de la tarifa");

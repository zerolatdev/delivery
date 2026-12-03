/** Hecho de negocio ya ocurrido. El payload lleva solo IDs y datos no personales (LOPDP). */
export interface DomainEvent<TType extends `${string}.${string}` = `${string}.${string}`, TPayload = unknown> {
  /** `modulo.hecho_en_pasado`, p. ej. "identity.account_deleted". */
  readonly type: TType;
  /** Sube solo con cambios incompatibles del payload. */
  readonly version: number;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly occurredAt: Date;
  readonly payload: TPayload;
}

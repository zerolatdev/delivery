import type { ConsentPurpose, ConsentSource, LegalDocumentKind } from "@delivery/shared";
import { type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";

/** Versión de un documento legal tal como la prueba la necesita. */
export interface LegalDocumentRef {
  readonly id: string;
  readonly kind: LegalDocumentKind;
  readonly contentHash: string;
}

/** Inmutable: el ledger solo agrega eventos (CLAUDE.md regla 13). */
export interface ConsentEvent {
  readonly purpose: ConsentPurpose;
  readonly granted: boolean;
  /** El documento aceptado, para términos y privacidad; null para marketing. */
  readonly legalDocument: LegalDocumentRef | null;
  readonly source: ConsentSource;
  readonly occurredAt: Date;
}

export type ConsentError = DomainError<"LEGAL_DOCUMENT_OUTDATED">;

/** Estado vigente de los consentimientos de una cuenta: el último evento por propósito. */
export class ConsentLedger {
  private readonly latest = new Map<ConsentPurpose, ConsentEvent>();

  /** `history` en orden cronológico. */
  constructor(history: readonly ConsentEvent[]) {
    for (const event of history) this.latest.set(event.purpose, event);
  }

  isGranted(purpose: ConsentPurpose): boolean {
    return this.latest.get(purpose)?.granted ?? false;
  }

  /** Documentos vigentes que la cuenta aún no aceptó: la app muestra una pantalla bloqueante. */
  pendingAcceptances(current: readonly LegalDocumentRef[]): LegalDocumentRef[] {
    return current.filter((doc) => {
      const accepted = this.latest.get(doc.kind);
      return !accepted?.granted || accepted.legalDocument?.id !== doc.id;
    });
  }

  /**
   * Aceptar términos y privacidad. Los ids aceptados deben cubrir exactamente las versiones vigentes:
   * si la app mostró un texto viejo, se rechaza y la app lo recarga. Lo ya aceptado no se repite.
   * Revocarlos no existe: eso es eliminar la cuenta.
   */
  acceptLegalDocuments(
    acceptedIds: readonly string[],
    current: readonly LegalDocumentRef[],
    source: ConsentSource,
    now: Date,
  ): Result<ConsentEvent[], ConsentError> {
    const accepted = new Set(acceptedIds);
    const upToDate = accepted.size === current.length && current.every((doc) => accepted.has(doc.id));
    if (!upToDate) return err(domainError("conflict", "LEGAL_DOCUMENT_OUTDATED", "Los documentos aceptados no son los vigentes"));

    const events = this.pendingAcceptances(current).map((doc) =>
      this.append({ purpose: doc.kind, granted: true, legalDocument: doc, source, occurredAt: now }),
    );
    return ok(events);
  }

  /** Dar o retirar el consentimiento de marketing. Si no cambia el estado, no hay evento (PUT idempotente). */
  setMarketing(granted: boolean, source: ConsentSource, now: Date): ConsentEvent | null {
    if (this.isGranted("marketing") === granted) return null;
    return this.append({ purpose: "marketing", granted, legalDocument: null, source, occurredAt: now });
  }

  private append(event: ConsentEvent): ConsentEvent {
    this.latest.set(event.purpose, event);
    return event;
  }
}

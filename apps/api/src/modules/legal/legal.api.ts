import type { LegalDocumentKind } from "@delivery/shared";

export interface CurrentLegalDocument {
  readonly id: string;
  readonly kind: LegalDocumentKind;
  readonly version: string;
  readonly contentHash: string;
}

/** Fachada del módulo legal para otros módulos. */
export interface LegalApi {
  /** La versión vigente de cada tipo de documento. */
  currentDocuments(): Promise<CurrentLegalDocument[]>;
}

export const LEGAL_API = Symbol("LEGAL_API");

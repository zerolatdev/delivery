import type { LegalDocumentRef } from "../consent-ledger.js";

/** Versiones vigentes de términos y privacidad (adaptador hacia el módulo legal). */
export interface LegalCatalog {
  current(): Promise<LegalDocumentRef[]>;
}

export const LEGAL_CATALOG = Symbol("LEGAL_CATALOG");

import type { LegalDocumentKind } from "@delivery/shared";
import type { ConsentLedger, LegalDocumentRef } from "../../domain/consent-ledger.js";

export interface ConsentStateView {
  readonly marketing: boolean;
  readonly pendingAcceptances: readonly { readonly id: string; readonly kind: LegalDocumentKind }[];
}

export function consentStateOf(ledger: ConsentLedger, current: readonly LegalDocumentRef[]): ConsentStateView {
  return {
    marketing: ledger.isGranted("marketing"),
    pendingAcceptances: ledger.pendingAcceptances(current).map(({ id, kind }) => ({ id, kind })),
  };
}

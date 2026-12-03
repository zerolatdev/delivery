import type { LegalApi } from "../../../legal/index.js";
import type { LegalDocumentRef } from "../../domain/consent-ledger.js";
import type { LegalCatalog } from "../../domain/ports/legal-catalog.js";

export class LegalApiCatalog implements LegalCatalog {
  constructor(private readonly legal: LegalApi) {}

  async current(): Promise<LegalDocumentRef[]> {
    return (await this.legal.currentDocuments()).map(({ id, kind, contentHash }) => ({ id, kind, contentHash }));
  }
}

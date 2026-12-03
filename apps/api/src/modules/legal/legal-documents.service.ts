import { Inject, Injectable } from "@nestjs/common";
import type { LegalDocument } from "@delivery/shared";
import { desc } from "drizzle-orm";
import { DB, type Db } from "../../platform/db/index.js";
import { legalDocuments } from "./schema.js";

@Injectable()
export class LegalDocumentsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** La versión vigente de cada tipo: la de publicación más reciente. */
  async current(): Promise<LegalDocument[]> {
    const rows = await this.db
      .selectDistinctOn([legalDocuments.kind])
      .from(legalDocuments)
      .orderBy(legalDocuments.kind, desc(legalDocuments.publishedAt));
    return rows.map((row) => ({ ...row, publishedAt: row.publishedAt.toISOString() }));
  }
}

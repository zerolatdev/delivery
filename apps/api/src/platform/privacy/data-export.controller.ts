import { Controller, Get, Header, Inject } from "@nestjs/common";
import type { PersonalDataExport } from "@delivery/shared";
import { CurrentPrincipal, type Principal } from "../auth/index.js";
import { PERSONAL_DATA_SOURCES, type PersonalDataSource } from "./personal-data-source.js";

@Controller("me/data-export")
export class DataExportController {
  constructor(@Inject(PERSONAL_DATA_SOURCES) private readonly sources: readonly PersonalDataSource[]) {}

  /** Solo la cuenta del token: el id nunca viene de la request. */
  @Get()
  @Header("Cache-Control", "no-store")
  async export(@CurrentPrincipal() principal: Principal): Promise<PersonalDataExport> {
    const sections: Record<string, unknown> = {};
    for (const source of this.sources) sections[source.section] = await source.exportFor(principal.accountId);
    return { accountId: principal.accountId, exportedAt: new Date().toISOString(), sections };
  }
}

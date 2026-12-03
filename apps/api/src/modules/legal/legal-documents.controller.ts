import { Controller, Get } from "@nestjs/common";
import type { CurrentLegalDocumentsResponse } from "@delivery/shared";
import { Public } from "../../platform/auth/index.js";
import { LegalDocumentsService } from "./legal-documents.service.js";

@Public()
@Controller("legal-documents")
export class LegalDocumentsController {
  constructor(private readonly legal: LegalDocumentsService) {}

  @Get("current")
  async current(): Promise<CurrentLegalDocumentsResponse> {
    return { documents: await this.legal.current() };
  }
}

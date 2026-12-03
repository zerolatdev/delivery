import { Inject, Module, type OnApplicationBootstrap } from "@nestjs/common";
import { ENV, type Env } from "../../platform/config/index.js";
import { LegalDocumentsController } from "./legal-documents.controller.js";
import { LegalDocumentsService } from "./legal-documents.service.js";

@Module({
  controllers: [LegalDocumentsController],
  providers: [LegalDocumentsService],
})
export class LegalModule implements OnApplicationBootstrap {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly legal: LegalDocumentsService,
  ) {}

  // No se lanza a usuarios reales con textos provisionales (spec: versión "0-borrador").
  async onApplicationBootstrap(): Promise<void> {
    if (this.env.NODE_ENV !== "production") return;
    const drafts = (await this.legal.current()).filter((doc) => doc.isDraft);
    if (drafts.length > 0) {
      const names = drafts.map((doc) => `${doc.kind}@${doc.version}`).join(", ");
      throw new Error(`Documentos legales vigentes en borrador, no se puede arrancar en producción: ${names}`);
    }
  }
}

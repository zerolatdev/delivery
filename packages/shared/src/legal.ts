import { z } from "zod";

export const LEGAL_DOCUMENT_KINDS = ["terms", "privacy_policy"] as const;
export const legalDocumentKindSchema = z.enum(LEGAL_DOCUMENT_KINDS);
export type LegalDocumentKind = z.infer<typeof legalDocumentKindSchema>;

export const legalDocumentSchema = z.object({
  id: z.uuid(),
  kind: legalDocumentKindSchema,
  version: z.string().min(1),
  /** Texto provisional: no se lanza a usuarios reales con un borrador vigente. */
  isDraft: z.boolean(),
  content: z.string().min(1),
  /** sha256 hexadecimal del contenido: lo que el consentimiento guarda como prueba. */
  contentHash: z.string().regex(/^[0-9a-f]{64}$/),
  publishedAt: z.iso.datetime({ offset: true }),
});
export type LegalDocument = z.infer<typeof legalDocumentSchema>;

/** GET /v1/legal-documents/current: la versión vigente de cada tipo, para mostrar antes de registrarse. */
export const currentLegalDocumentsResponseSchema = z.object({
  documents: z.array(legalDocumentSchema),
});
export type CurrentLegalDocumentsResponse = z.infer<typeof currentLegalDocumentsResponseSchema>;

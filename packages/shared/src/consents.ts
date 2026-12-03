import { z } from "zod";

/** Un solo propósito de marketing (decisión D4); se divide por canal cuando haga falta. */
export const CONSENT_PURPOSES = ["terms", "privacy_policy", "marketing"] as const;
export const consentPurposeSchema = z.enum(CONSENT_PURPOSES);
export type ConsentPurpose = z.infer<typeof consentPurposeSchema>;

export const CONSENT_SOURCES = ["mobile", "web"] as const;
export const consentSourceSchema = z.enum(CONSENT_SOURCES);
export type ConsentSource = z.infer<typeof consentSourceSchema>;

/** Estado vigente de los consentimientos de la cuenta autenticada. */
export const consentStateSchema = z.object({
  marketing: z.boolean(),
  /**
   * Versiones vigentes de términos o privacidad que la cuenta aún no aceptó. Si no está vacío,
   * la app muestra una pantalla bloqueante con esos textos (GET /v1/legal-documents/current).
   */
  pendingAcceptances: z.array(z.object({ id: z.uuid(), kind: z.enum(["terms", "privacy_policy"]) })),
});
export type ConsentState = z.infer<typeof consentStateSchema>;

/** PUT /v1/me/consents/marketing: idempotente; repetir el mismo valor no agrega un registro. */
export const setMarketingConsentRequestSchema = z.object({ granted: z.boolean(), source: consentSourceSchema });
export type SetMarketingConsentRequest = z.infer<typeof setMarketingConsentRequestSchema>;

/** POST /v1/me/legal-acceptances: aceptar las versiones vigentes (todas, como en el registro). */
export const acceptLegalDocumentsRequestSchema = z.object({
  documentIds: z.array(z.uuid()).min(1).max(5),
  source: consentSourceSchema,
});
export type AcceptLegalDocumentsRequest = z.infer<typeof acceptLegalDocumentsRequestSchema>;

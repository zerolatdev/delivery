import { z } from "zod";

/** Un solo propósito de marketing (decisión D4); se divide por canal cuando haga falta. */
export const CONSENT_PURPOSES = ["terms", "privacy_policy", "marketing"] as const;
export const consentPurposeSchema = z.enum(CONSENT_PURPOSES);
export type ConsentPurpose = z.infer<typeof consentPurposeSchema>;

export const CONSENT_SOURCES = ["mobile", "web"] as const;
export const consentSourceSchema = z.enum(CONSENT_SOURCES);
export type ConsentSource = z.infer<typeof consentSourceSchema>;

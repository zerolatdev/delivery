import { z } from "zod";
import { accountStatusSchema, roleSchema, roleStatusSchema } from "./account";
import { consentStateSchema } from "./consents";

/** GET /v1/me: la cuenta autenticada y sus roles (los no aprobados también, para mostrar su estado). */
export const meResponseSchema = z.object({
  account: z.object({ id: z.uuid(), email: z.email().nullable(), status: accountStatusSchema }),
  roles: z.array(z.object({ role: roleSchema, status: roleStatusSchema })),
  consents: consentStateSchema,
});
export type MeResponse = z.infer<typeof meResponseSchema>;

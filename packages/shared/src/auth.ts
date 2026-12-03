import { z } from "zod";
import { consentSourceSchema } from "./consents";

/**
 * POST /v1/auth/register (público): registro de cliente **sin contraseña**. La persona la elige
 * después de abrir el enlace del correo de confirmación (con sesión, vía Supabase `updateUser`),
 * así nadie puede fijar la contraseña de un correo ajeno (pre-secuestro de cuenta).
 */
export const registerCustomerRequestSchema = z.object({
  email: z.email().max(254),
  fullName: z.string().trim().min(2).max(100),
  /** Celular de Ecuador: 09XXXXXXXX o +5939XXXXXXXX. */
  phone: z.string().trim().min(10).max(20),
  /** Ids de los documentos legales vigentes que la persona vio y aceptó (casilla obligatoria). */
  acceptedDocumentIds: z.array(z.uuid()).min(1).max(5),
  /** Casilla aparte y opcional, no premarcada. */
  marketingOptIn: z.boolean(),
  source: consentSourceSchema,
});
export type RegisterCustomerRequest = z.infer<typeof registerCustomerRequestSchema>;

/** Siempre la misma respuesta (202), exista o no el correo: no revela cuentas. */
export const registerCustomerResponseSchema = z.object({ status: z.literal("check_email") });
export type RegisterCustomerResponse = z.infer<typeof registerCustomerResponseSchema>;

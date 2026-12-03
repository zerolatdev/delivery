import { z } from "zod";

export const customerProfileSchema = z.object({
  fullName: z.string(),
  /** E.164: +5939XXXXXXXX. */
  phone: z.string(),
  /** El celular no se usa para notificaciones hasta verificarlo (OTP). */
  phoneVerified: z.boolean(),
});
export type CustomerProfile = z.infer<typeof customerProfileSchema>;

/** GET /v1/me/profile. `null`: perfil incompleto, la app pide nombre y celular. */
export const customerProfileResponseSchema = z.object({ profile: customerProfileSchema.nullable() });
export type CustomerProfileResponse = z.infer<typeof customerProfileResponseSchema>;

/** PATCH /v1/me/profile: cambios parciales; si aún no hay perfil, se requieren ambos campos. */
export const updateCustomerProfileRequestSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().min(10).max(20).optional(),
  })
  .refine((body) => body.fullName !== undefined || body.phone !== undefined, { message: "Sin cambios" });
export type UpdateCustomerProfileRequest = z.infer<typeof updateCustomerProfileRequestSchema>;

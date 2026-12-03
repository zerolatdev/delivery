import { z } from "zod";
import { geoPointSchema } from "./coverage";

const label = z.string().trim().min(1).max(30);
/** Zumba tiene direcciones informales: la referencia escrita es obligatoria. */
const reference = z.string().trim().min(5).max(200);
const optionalText = z.string().trim().max(100).optional();

/** POST /v1/me/addresses (con cabecera Idempotency-Key). */
export const createAddressRequestSchema = z.object({
  label,
  location: geoPointSchema,
  reference,
  street: optionalText,
  neighborhood: optionalText,
});
export type CreateAddressRequest = z.infer<typeof createAddressRequestSchema>;

/** PATCH /v1/me/addresses/:id: cambios parciales; `null` borra un campo opcional. */
export const updateAddressRequestSchema = z
  .object({
    label: label.optional(),
    location: geoPointSchema.optional(),
    reference: reference.optional(),
    street: optionalText.or(z.null()),
    neighborhood: optionalText.or(z.null()),
  })
  .refine((body) => Object.values(body).some((v) => v !== undefined), { message: "Sin cambios" });
export type UpdateAddressRequest = z.infer<typeof updateAddressRequestSchema>;

export const addressSchema = z.object({
  id: z.uuid(),
  label: z.string(),
  location: geoPointSchema,
  reference: z.string(),
  street: z.string().nullable(),
  neighborhood: z.string().nullable(),
  isDefault: z.boolean(),
  /** Calculado al consultar: un área puede cambiar después de guardar la dirección. */
  inServiceArea: z.boolean(),
});
export type AddressDto = z.infer<typeof addressSchema>;

export const addressResponseSchema = z.object({ address: addressSchema });
export const addressListResponseSchema = z.object({ addresses: z.array(addressSchema) });
export type AddressListResponse = z.infer<typeof addressListResponseSchema>;

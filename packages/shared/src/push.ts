import { z } from "zod";

export const PUSH_PLATFORMS = ["ios", "android"] as const;
export const pushPlatformSchema = z.enum(PUSH_PLATFORMS);
export type PushPlatform = z.infer<typeof pushPlatformSchema>;

/** Token del Expo Push Service (decisión D12): ExponentPushToken[...] o ExpoPushToken[...]. */
export const expoPushTokenSchema = z.string().max(200).regex(/^Expo(nent)?PushToken\[[^\]]+\]$/);

/**
 * PUT /v1/me/push-devices: idempotente por token. `installationId` es un UUID que la app genera una vez
 * por instalación y guarda en el almacenamiento seguro. Si el token ya es de otra cuenta y llega con
 * otro `installationId` (p. ej. reinstalación en iOS con el mismo token de APNs), no se transfiere: el
 * servidor envía a ese token un aviso con un código y responde `verification_sent`. Solo el teléfono
 * que tiene el token recibe el código; la app lo devuelve en POST /v1/me/push-devices/verification.
 */
export const registerPushDeviceRequestSchema = z.object({
  token: expoPushTokenSchema,
  platform: pushPlatformSchema,
  installationId: z.uuid(),
});
export type RegisterPushDeviceRequest = z.infer<typeof registerPushDeviceRequestSchema>;

/** `rate_limited`: no se envió código (límite por token o por cuenta); reintentar tras `retryAfterSeconds`. */
export const registerPushDeviceResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("registered") }),
  z.object({ status: z.literal("verification_sent") }),
  z.object({ status: z.literal("rate_limited"), retryAfterSeconds: z.number().int().positive() }),
]);
export type RegisterPushDeviceResponse = z.infer<typeof registerPushDeviceResponseSchema>;

/** `data.type` del aviso que lleva el código. La app no lo muestra: lo devuelve sola. */
export const PUSH_DEVICE_CHALLENGE_TYPE = "push_device_challenge";

/** POST /v1/me/push-devices/verification: prueba de que esta instalación tiene el token. */
export const verifyPushDeviceRequestSchema = z.object({
  token: expoPushTokenSchema,
  installationId: z.uuid(),
  code: z.string().min(16).max(100),
});
export type VerifyPushDeviceRequest = z.infer<typeof verifyPushDeviceRequestSchema>;

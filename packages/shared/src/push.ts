import { z } from "zod";

export const PUSH_PLATFORMS = ["ios", "android"] as const;
export const pushPlatformSchema = z.enum(PUSH_PLATFORMS);
export type PushPlatform = z.infer<typeof pushPlatformSchema>;

/** Token del Expo Push Service (decisión D12): ExponentPushToken[...] o ExpoPushToken[...]. */
export const expoPushTokenSchema = z.string().max(200).regex(/^Expo(nent)?PushToken\[[^\]]+\]$/);

/**
 * PUT /v1/me/push-devices: idempotente por token. `installationId` es un UUID que la app genera una vez
 * por instalación y guarda en el almacenamiento seguro. Si otra cuenta inicia sesión en el mismo
 * teléfono, el token pasa a esa cuenta solo si trae el mismo `installationId`; si no, 409
 * `PUSH_DEVICE_TAKEN` (conocer el token no basta para quedarse con los avisos de otro dispositivo).
 */
export const registerPushDeviceRequestSchema = z.object({
  token: expoPushTokenSchema,
  platform: pushPlatformSchema,
  installationId: z.uuid(),
});
export type RegisterPushDeviceRequest = z.infer<typeof registerPushDeviceRequestSchema>;

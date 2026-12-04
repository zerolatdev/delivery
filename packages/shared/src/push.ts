import { z } from "zod";

export const PUSH_PLATFORMS = ["ios", "android"] as const;
export const pushPlatformSchema = z.enum(PUSH_PLATFORMS);
export type PushPlatform = z.infer<typeof pushPlatformSchema>;

/** Token del Expo Push Service (decisión D12): ExponentPushToken[...] o ExpoPushToken[...]. */
export const expoPushTokenSchema = z.string().max(200).regex(/^Expo(nent)?PushToken\[[^\]]+\]$/);

/**
 * PUT /v1/me/push-devices: idempotente por token. Si el mismo teléfono inicia sesión con otra cuenta,
 * el token pasa a esa cuenta (un dispositivo recibe los avisos de quien tiene la sesión abierta).
 */
export const registerPushDeviceRequestSchema = z.object({ token: expoPushTokenSchema, platform: pushPlatformSchema });
export type RegisterPushDeviceRequest = z.infer<typeof registerPushDeviceRequestSchema>;

/**
 * Cuentas del libro (spec de finanzas en efectivo §5.1). `courier_balance` en débito = el repartidor
 * debe a la plataforma; en crédito = la plataforma le debe a él.
 */
export type PlatformAccountKind =
  | "food_in_transit" // comida pagada al comercio y aún sin cobrar al cliente
  | "commission_revenue"
  | "failed_delivery_loss"
  | "manual_adjustments"
  | "platform_cash";
export type AccountKind = "courier_balance" | PlatformAccountKind;

/** Solo la cuenta del repartidor tiene dueño; las demás son de la plataforma. */
export type AccountRef =
  | { readonly kind: "courier_balance"; readonly ownerId: string }
  | { readonly kind: PlatformAccountKind; readonly ownerId: null };

export const courierAccount = (courierId: string): AccountRef => ({ kind: "courier_balance", ownerId: courierId });
export const platformAccount = (kind: PlatformAccountKind): AccountRef => ({ kind, ownerId: null });

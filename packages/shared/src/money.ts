import { z } from "zod";

/** Monto en centavos enteros de dólar; la app formatea (`$2,50`). Compartido por catálogo y pedidos. */
export const moneySchema = z.object({
  cents: z.int().nonnegative(),
  currency: z.literal("USD"),
});
export type MoneyDto = z.infer<typeof moneySchema>;

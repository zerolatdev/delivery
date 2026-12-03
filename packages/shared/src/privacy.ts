import { z } from "zod";

/**
 * GET /v1/me/data-export (LOPDP, derecho de acceso y portabilidad). Cada módulo aporta su sección
 * ("account", "customer", luego "orders"...); el contenido de cada sección lo define su módulo.
 */
export const personalDataExportSchema = z.object({
  accountId: z.uuid(),
  exportedAt: z.iso.datetime({ offset: true }),
  sections: z.record(z.string(), z.unknown()),
});
export type PersonalDataExport = z.infer<typeof personalDataExportSchema>;

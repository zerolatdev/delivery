import { createHash } from "node:crypto";
import { storeMenuResponseSchema } from "@delivery/shared";
import { z } from "zod";
import type { StoreMenuHead } from "../../application/get-store-menu/get-store-menu.handler.js";
import { toStoreSummary } from "./menu.presenter.js";

// Si un despliegue cambia el contrato, las copias guardadas por la app dejan de valer aunque el menú sea el mismo.
const CONTRACT = JSON.stringify(z.toJSONSchema(storeMenuResponseSchema));

/** Cambia con el menú (versión), con el perfil del comercio y cuando abre o cierra. */
export function menuEtag({ store, menuVersion }: StoreMenuHead, now: Date): string {
  const content = JSON.stringify([CONTRACT, menuVersion, toStoreSummary(store, now, null)]);
  return `W/"${createHash("sha256").update(content).digest("base64url")}"`;
}

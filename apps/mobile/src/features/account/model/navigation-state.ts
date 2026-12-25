import type { MeResponse, Role } from "@delivery/shared";

export type Area = "admin" | "customer" | "merchant" | "courier";

export type NavigationState =
  | { kind: "loading" }
  | { kind: "signed_out" }
  /** Entró por el enlace del correo y aún no eligió contraseña. */
  | { kind: "set_password" }
  /** Sesión válida pero no se pudo cargar la cuenta (sin red, API caído). */
  | { kind: "unavailable" }
  /** Hay versiones nuevas de términos o privacidad sin aceptar: pantalla bloqueante. */
  | { kind: "accept_terms" }
  /** Sin rol aprobado (p. ej. repartidor en revisión). */
  | { kind: "pending" }
  | { kind: "area"; area: Area };

// Con varios roles aprobados entra al primero (admin antes: si no, no podría llegar a su área); el selector de rol llega cuando exista ese caso.
const PRIORITY: readonly Area[] = ["admin", "customer", "merchant", "courier"];

export function areaOf(roles: MeResponse["roles"]): Area | null {
  const approved = new Set<Role>(roles.filter((r) => r.status === "approved").map((r) => r.role));
  return PRIORITY.find((area) => approved.has(area)) ?? null;
}

/** A qué grupo de rutas va la app según la sesión y GET /v1/me. */
export function navigationStateOf(
  session: "loading" | "signed_in" | "signed_out" | "password_required",
  me: { status: "pending" | "error" | "success"; data?: MeResponse },
): NavigationState {
  if (session === "loading") return { kind: "loading" };
  if (session === "signed_out") return { kind: "signed_out" };
  if (session === "password_required") return { kind: "set_password" };
  if (me.status === "pending") return { kind: "loading" };
  // Con datos previos, un refresco fallido (señal irregular) no saca a la persona de su pantalla.
  if (!me.data) return { kind: "unavailable" };
  if (me.data.consents.pendingAcceptances.length > 0) return { kind: "accept_terms" };
  const area = areaOf(me.data.roles);
  return area ? { kind: "area", area } : { kind: "pending" };
}

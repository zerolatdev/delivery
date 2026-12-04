/** «3:20» hasta el plazo, o `null` si ya venció. */
export function countdown(dueIso: string, nowMs: number): string | null {
  const left = Math.ceil((new Date(dueIso).getTime() - nowMs) / 1000);
  if (left <= 0) return null;
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/** Cuánto falta para la hora estimada de listo, o cuánto va de atraso (en minutos enteros). */
export function readiness(readyIso: string, nowMs: number): { late: boolean; minutes: number } {
  const diff = new Date(readyIso).getTime() - nowMs;
  return diff >= 0 ? { late: false, minutes: Math.ceil(diff / 60_000) } : { late: true, minutes: Math.ceil(-diff / 60_000) };
}

/** Tiempos de preparación sugeridos (el API acepta 5–120). */
export const PREP_OPTIONS = [10, 20, 30] as const;

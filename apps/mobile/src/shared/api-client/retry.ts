import { ApiError } from "./errors";

export const MAX_QUERY_RETRIES = 3;

/**
 * Espera antes del reintento `attempt` (0 = primero): exponencial con full jitter.
 * El azar evita que muchos teléfonos reintenten a la vez cuando vuelve la señal.
 */
export function backoffMs(attempt: number, random: () => number = Math.random, baseMs = 1_000, capMs = 30_000): number {
  return Math.floor(random() * Math.min(capMs, baseMs * 2 ** Math.max(0, attempt)));
}

/** Política de reintento de lecturas: solo fallos transitorios del API, hasta MAX_QUERY_RETRIES. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  return error instanceof ApiError && error.transient && failureCount < MAX_QUERY_RETRIES;
}

/**
 * Reintenta una mutación ante fallos transitorios (señal irregular), con backoff. No reintenta 429:
 * el servidor pidió esperar y reintentar solo consume el cupo.
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  { attempts = 3, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), random = Math.random } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const retryable = error instanceof ApiError && error.transient && error.status !== 429;
      if (!retryable || attempt + 1 >= attempts) throw error;
      await sleep(backoffMs(attempt, random));
    }
  }
}

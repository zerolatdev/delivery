import { QueryClient } from "@tanstack/react-query";
import { backoffMs, shouldRetryQuery } from "@/shared/api-client/retry";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetryQuery, retryDelay: (attempt) => backoffMs(attempt) },
      // Las mutaciones no se reintentan solas: necesitan Idempotency-Key (llega con la primera mutación).
      mutations: { retry: false },
    },
  });
}

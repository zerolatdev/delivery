import { failedEventsResponseSchema, retryEventsResponseSchema } from "@delivery/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";

const POLL_MS = 15_000;
const KEY = ["admin", "failed-events"] as const;

export function useFailedEvents() {
  const { http } = useAppServices();
  return useQuery({
    queryKey: KEY,
    refetchInterval: POLL_MS,
    queryFn: ({ signal }) => http.request("/v1/admin/events/failed", { schema: failedEventsResponseSchema, auth: true, signal }),
  });
}

/** Devuelve a la cola un evento o, sin id, todos los fallidos. Repetirlo no procesa nada dos veces. */
export function useRetryEvents() {
  const { http } = useAppServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string | null) =>
      withRetry(() =>
        http.request(id ? `/v1/admin/events/${id}/retry` : "/v1/admin/events/failed/retry", {
          method: "POST",
          schema: retryEventsResponseSchema,
          auth: true,
        }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

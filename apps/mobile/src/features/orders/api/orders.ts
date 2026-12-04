import { type CancelOrderRequest, IDEMPOTENCY_KEY_HEADER, type OrderDto, orderListResponseSchema, orderResponseSchema } from "@delivery/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";

const ACTIVE_POLL_MS = 15_000;
const CLOSED = new Set<OrderDto["status"]>(["DELIVERED", "DELIVERY_FAILED", "REJECTED", "CANCELLED"]);
export const orderQueryKey = (id: string) => ["orders", id] as const;

/** Pedido del cliente. Mientras está en curso se consulta cada 15 s (sin tiempo real todavía). */
export function useOrder(id: string) {
  const { http } = useAppServices();
  return useQuery({
    queryKey: orderQueryKey(id),
    queryFn: async ({ signal }) => (await http.request(`/v1/orders/${id}`, { schema: orderResponseSchema, auth: true, signal })).order,
    refetchInterval: (query) => (query.state.data && CLOSED.has(query.state.data.status) ? false : ACTIVE_POLL_MS),
  });
}

/** Cancela (solo en PLACED). La misma clave en los reintentos: repetir no falla si ya se canceló. */
export function useCancelOrder(id: string) {
  const { http } = useAppServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, idempotencyKey }: { body: CancelOrderRequest; idempotencyKey: string }) =>
      (
        await withRetry(() =>
          http.request(`/v1/orders/${id}/cancel`, {
            method: "POST",
            body,
            schema: orderResponseSchema,
            auth: true,
            headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
          }),
        )
      ).order,
    onSuccess: (order) => queryClient.setQueryData(orderQueryKey(id), order),
    onSettled: () => queryClient.invalidateQueries({ queryKey: orderQueryKey(id) }),
  });
}

/** GET /v1/me/orders, más recientes primero, de a 20 por página. */
export function useMyOrders() {
  const { http } = useAppServices();
  return useInfiniteQuery({
    queryKey: ["orders", "mine"],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      http.request(`/v1/me/orders${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`, {
        schema: orderListResponseSchema,
        auth: true,
        signal,
      }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

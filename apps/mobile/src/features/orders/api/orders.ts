import { type CancelOrderRequest, IDEMPOTENCY_KEY_HEADER, type OrderDto, orderListResponseSchema, orderResponseSchema, orderTrackingResponseSchema } from "@delivery/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";

const ACTIVE_POLL_MS = 15_000;
const TRACKING_POLL_MS = 10_000;
/** Hay entrega que seguir desde que el comercio acepta hasta que se cierra. */
const TRACKABLE = new Set<OrderDto["status"]>(["ACCEPTED", "READY_FOR_PICKUP", "PICKED_UP"]);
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

/** Repartidor del pedido: cada 10 s y solo con la pantalla enfocada (batería y datos). */
export function useOrderTracking(id: string, status: OrderDto["status"], focused: boolean) {
  const { http } = useAppServices();
  return useQuery({
    queryKey: [...orderQueryKey(id), "tracking"],
    enabled: focused && TRACKABLE.has(status),
    refetchInterval: TRACKING_POLL_MS,
    queryFn: ({ signal }) => http.request(`/v1/orders/${id}/tracking`, { schema: orderTrackingResponseSchema, auth: true, signal }),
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

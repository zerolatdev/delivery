import {
  type AcceptOrderRequest,
  IDEMPOTENCY_KEY_HEADER,
  type MerchantCancelOrderRequest,
  type OrderStatus,
  orderListResponseSchema,
  orderResponseSchema,
  type RejectOrderRequest,
} from "@delivery/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";

const POLL_MS = 15_000; // sin tiempo real todavía: la bandeja consulta cada 15 s
const KEY = ["merchant-orders"] as const;

/** Pedidos del comercio en un estado (hasta 50: una bandeja rara vez tiene más a la vez). */
export function useMerchantOrders(status: OrderStatus) {
  const { http } = useAppServices();
  return useQuery({
    queryKey: [...KEY, "list", status],
    refetchInterval: POLL_MS,
    queryFn: ({ signal }) => http.request(`/v1/merchant/orders?status=${status}&limit=50`, { schema: orderListResponseSchema, auth: true, signal }),
  });
}

/** Detalle (líneas, efectivo, plazos): la lista solo trae el resumen. */
export function useMerchantOrder(id: string) {
  const { http } = useAppServices();
  return useQuery({
    queryKey: [...KEY, "detail", id],
    queryFn: async ({ signal }) => (await http.request(`/v1/merchant/orders/${id}`, { schema: orderResponseSchema, auth: true, signal })).order,
  });
}

export type MerchantAction =
  | { kind: "accept"; body: AcceptOrderRequest }
  | { kind: "reject"; body: RejectOrderRequest }
  | { kind: "ready"; body?: undefined }
  | { kind: "cancel"; body: MerchantCancelOrderRequest };

/** Ejecuta una acción con Idempotency-Key (reintentos seguros) y refresca la bandeja. */
export function useMerchantAction(id: string) {
  const { http } = useAppServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ action, idempotencyKey }: { action: MerchantAction; idempotencyKey: string }) =>
      (
        await withRetry(() =>
          http.request(`/v1/merchant/orders/${id}/${action.kind}`, {
            method: "POST",
            body: action.body,
            schema: orderResponseSchema,
            auth: true,
            headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
          }),
        )
      ).order,
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

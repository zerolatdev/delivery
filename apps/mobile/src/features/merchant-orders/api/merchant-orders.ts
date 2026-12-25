import {
  type AcceptOrderRequest,
  IDEMPOTENCY_KEY_HEADER,
  type MerchantCancelOrderRequest,
  merchantInboxResponseSchema,
  type OrderPayoutResponse,
  orderPayoutResponseSchema,
  orderResponseSchema,
  type RejectOrderRequest,
} from "@delivery/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";
import { groupInbox } from "../model/inbox";
import { payoutPolling } from "../model/payout";

const POLL_MS = 15_000; // sin tiempo real todavía: la bandeja consulta cada 15 s
const KEY = ["merchant-orders"] as const;

/** Pedidos por atender, repartidos por pestaña: una sola petición para toda la bandeja. */
export function useMerchantInbox() {
  const { http } = useAppServices();
  return useQuery({
    queryKey: [...KEY, "inbox"],
    refetchInterval: POLL_MS,
    queryFn: async ({ signal }) =>
      groupInbox((await http.request("/v1/merchant/orders/inbox", { schema: merchantInboxResponseSchema, auth: true, signal })).orders),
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

/** Lo que el repartidor le paga al recoger; `null` hasta que se calcula. */
export function useOrderPayout(id: string) {
  const { http } = useAppServices();
  return useQuery<OrderPayoutResponse["payout"]>({
    queryKey: [...KEY, "payout", id],
    refetchInterval: ({ state }) => payoutPolling(state.data),
    queryFn: async ({ signal }) =>
      (await http.request(`/v1/merchant/orders/${id}/payout`, { schema: orderPayoutResponseSchema, auth: true, signal })).payout,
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

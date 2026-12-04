import {
  type CheckoutQuoteRequest,
  checkoutQuoteResponseSchema,
  IDEMPOTENCY_KEY_HEADER,
  type PlaceOrderRequest,
  orderResponseSchema,
} from "@delivery/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";

/** Cotización del servidor: es la que vale (el carrito solo estima). Se refresca al volver a la pantalla. */
export function useCheckoutQuote(request: CheckoutQuoteRequest | null) {
  const { http } = useAppServices();
  return useQuery({
    queryKey: ["checkout", "quote", request],
    enabled: request !== null,
    queryFn: ({ signal }) =>
      http.request("/v1/checkout/quote", { method: "POST", body: request, schema: checkoutQuoteResponseSchema, auth: true, signal }),
  });
}

/** Confirma el pedido. La misma Idempotency-Key en cada reintento: el servidor nunca crea dos pedidos. */
export function usePlaceOrder() {
  const { http } = useAppServices();
  return useMutation({
    mutationFn: async ({ body, idempotencyKey }: { body: PlaceOrderRequest; idempotencyKey: string }) =>
      (
        await withRetry(() =>
          http.request("/v1/orders", {
            method: "POST",
            body,
            schema: orderResponseSchema,
            auth: true,
            headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
          }),
        )
      ).order,
  });
}

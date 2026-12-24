import {
  type ActiveDelivery,
  availableDeliveriesResponseSchema,
  courierDeliveryResponseSchema,
  IDEMPOTENCY_KEY_HEADER,
  type ReleaseDeliveryRequest,
} from "@delivery/shared";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { ApiError } from "@/shared/api-client/errors";
import { withRetry } from "@/shared/api-client/retry";
import { newIdempotencyKey } from "@/shared/lib/idempotency";
import { useAppServices } from "@/shared/lib/services";
import { type Assignment, nextAssignment } from "../model/assignment";

const AVAILABLE_POLL_MS = 10_000; // el primero que acepta gana: conviene verla pronto
const MINE_POLL_MS = 15_000;
const AVAILABLE_KEY = ["courier", "available"] as const;
export const MY_DELIVERY_QUERY_KEY = ["courier", "delivery"] as const;

/** Entregas abiertas que puede tomar un repartidor en turno sin entrega en curso. */
export function useAvailableDeliveries() {
  const { http } = useAppServices();
  return useQuery({
    queryKey: AVAILABLE_KEY,
    refetchInterval: AVAILABLE_POLL_MS,
    queryFn: async ({ signal }) =>
      (await http.request("/v1/courier/deliveries/available", { schema: availableDeliveriesResponseSchema, auth: true, signal })).deliveries,
  });
}

/** La entrega en curso; se consulta seguido porque el comercio puede cancelarla. */
export function useMyDelivery() {
  const { http } = useAppServices();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: MY_DELIVERY_QUERY_KEY,
    refetchInterval: MINE_POLL_MS,
    queryFn: async ({ signal }) => {
      const { delivery } = await http.request("/v1/courier/me/delivery", { schema: courierDeliveryResponseSchema, auth: true, signal });
      return nextAssignment(queryClient.getQueryData<Assignment>(MY_DELIVERY_QUERY_KEY), delivery);
    },
  });
}

/** Guarda la entrega que devolvió una acción propia; frena la consulta en vuelo para que no la pise. */
export async function storeMyDelivery(queryClient: QueryClient, delivery: ActiveDelivery | null): Promise<void> {
  await queryClient.cancelQueries({ queryKey: MY_DELIVERY_QUERY_KEY });
  queryClient.setQueryData<Assignment>(MY_DELIVERY_QUERY_KEY, { delivery, lost: false });
}

/** Marca que el repartidor está cerrando su entrega (o que ya no, si el servidor lo rechazó). */
export function setClosing(queryClient: QueryClient, closing: boolean): void {
  queryClient.setQueryData<Assignment>(MY_DELIVERY_QUERY_KEY, (a) => a && { ...a, closing });
}

export function useDismissLost() {
  const queryClient = useQueryClient();
  return () => queryClient.setQueryData<Assignment>(MY_DELIVERY_QUERY_KEY, (a) => a && { ...a, lost: false });
}

type OnlineAction = { kind: "accept"; body?: undefined } | { kind: "release"; body: ReleaseDeliveryRequest };

/**
 * Aceptar o liberar: solo con señal (nunca se encolan, otro puede tomarla mientras tanto). Una
 * Idempotency-Key por intento: se reutiliza en reintentos y se descarta tras éxito o rechazo definitivo.
 */
export function useOnlineAction(deliveryId: string) {
  const { http } = useAppServices();
  const queryClient = useQueryClient();
  const keyRef = useRef<string | null>(null);
  return useMutation({
    networkMode: "always",
    mutationFn: async (action: OnlineAction) => {
      if (action.kind === "release") setClosing(queryClient, true);
      const key = (keyRef.current ??= newIdempotencyKey());
      const send = () =>
        http.request(`/v1/courier/deliveries/${deliveryId}/${action.kind}`, {
          method: "POST",
          body: action.body,
          schema: courierDeliveryResponseSchema,
          auth: true,
          headers: { [IDEMPOTENCY_KEY_HEADER]: key },
        });
      return (await withRetry(send)).delivery;
    },
    onSuccess: async (delivery) => {
      keyRef.current = null;
      await storeMyDelivery(queryClient, delivery);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.transient) return;
      keyRef.current = null;
      setClosing(queryClient, false);
    },
    // Turno, disponibles y entrega en curso: cualquiera pudo cambiar por otro lado.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["courier"] }),
  });
}

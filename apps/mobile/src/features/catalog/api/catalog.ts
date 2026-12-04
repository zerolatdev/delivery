import { storeListResponseSchema, storeMenuResponseSchema } from "@delivery/shared";
import { useQuery } from "@tanstack/react-query";
import type { HttpClient } from "@/shared/api-client/http";
import { useAppServices } from "@/shared/lib/services";

export interface DeliveryPoint {
  readonly lat: number;
  readonly lng: number;
}

export const catalogApi = {
  /** Públicos: no hace falta sesión para ver comercios y menús. */
  stores: (http: HttpClient, point: DeliveryPoint, signal?: AbortSignal) =>
    http.request(`/v1/stores?lat=${point.lat}&lng=${point.lng}`, { schema: storeListResponseSchema, signal }),
  menu: (http: HttpClient, storeId: string, signal?: AbortSignal) =>
    http.request(`/v1/stores/${encodeURIComponent(storeId)}/menu`, { schema: storeMenuResponseSchema, signal }),
};

/** Comercios con la tarifa de envío a `point`. Sin punto (sin dirección) no consulta. */
export function useStores(point: DeliveryPoint | null) {
  const { http } = useAppServices();
  return useQuery({
    queryKey: ["catalog", "stores", point?.lat, point?.lng],
    queryFn: async ({ signal }) => {
      if (!point) throw new Error("useStores sin punto de entrega");
      return (await catalogApi.stores(http, point, signal)).stores;
    },
    enabled: point !== null,
    // Abierto o cerrado cambia con la hora: se relee cada minuto mientras la pantalla está visible.
    refetchInterval: 60_000,
  });
}

export function useStoreMenu(storeId: string) {
  const { http } = useAppServices();
  return useQuery({
    queryKey: ["catalog", "menu", storeId],
    queryFn: ({ signal }) => catalogApi.menu(http, storeId, signal),
  });
}

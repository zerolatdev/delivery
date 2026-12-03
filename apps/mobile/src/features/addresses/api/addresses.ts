import {
  type AddressDto,
  addressListResponseSchema,
  addressResponseSchema,
  type CreateAddressRequest,
  IDEMPOTENCY_KEY_HEADER,
  serviceAreasResponseSchema,
  type UpdateAddressRequest,
} from "@delivery/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { HttpClient } from "@/shared/api-client/http";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";

export const ADDRESSES_QUERY_KEY = ["me", "addresses"] as const;
const SERVICE_AREAS_QUERY_KEY = ["coverage", "service-areas"] as const;
const noContent = z.undefined();

export const addressesApi = {
  list: (http: HttpClient, signal?: AbortSignal) =>
    http.request("/v1/me/addresses", { schema: addressListResponseSchema, auth: true, signal }),
  /** La misma clave en cada reintento: el servidor devuelve la dirección ya creada. */
  create: (http: HttpClient, body: CreateAddressRequest, idempotencyKey: string) =>
    withRetry(() =>
      http.request("/v1/me/addresses", {
        method: "POST",
        body,
        schema: addressResponseSchema,
        auth: true,
        headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
      }),
    ),
  // PATCH con los mismos cambios, PUT y DELETE son idempotentes en el servidor: se pueden reintentar.
  update: (http: HttpClient, id: string, body: UpdateAddressRequest) =>
    withRetry(() => http.request(`/v1/me/addresses/${id}`, { method: "PATCH", body, schema: addressResponseSchema, auth: true })),
  setDefault: (http: HttpClient, id: string) =>
    withRetry(() => http.request(`/v1/me/addresses/${id}/default`, { method: "PUT", schema: noContent, auth: true })),
  remove: (http: HttpClient, id: string) =>
    withRetry(() => http.request(`/v1/me/addresses/${id}`, { method: "DELETE", schema: noContent, auth: true })),
  serviceAreas: (http: HttpClient, signal?: AbortSignal) =>
    http.request("/v1/coverage/service-areas", { schema: serviceAreasResponseSchema, signal }),
};

export function useAddresses() {
  const { http } = useAppServices();
  return useQuery({
    queryKey: ADDRESSES_QUERY_KEY,
    queryFn: async ({ signal }) => (await addressesApi.list(http, signal)).addresses,
  });
}

/** Zonas atendidas para dibujar en el mapa; cambian poco. */
export function useServiceAreas() {
  const { http } = useAppServices();
  return useQuery({
    queryKey: SERVICE_AREAS_QUERY_KEY,
    queryFn: async ({ signal }) => (await addressesApi.serviceAreas(http, signal)).areas,
    staleTime: 60 * 60 * 1000,
  });
}

function useAddressMutation<V>(mutate: (http: HttpClient, vars: V) => Promise<unknown>) {
  const { http } = useAppServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: V) => mutate(http, vars),
    // Crear, borrar o cambiar la predeterminada puede tocar varias: se relee la lista.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ADDRESSES_QUERY_KEY }),
  });
}

export const useCreateAddress = () =>
  useAddressMutation(async (http, v: { body: CreateAddressRequest; idempotencyKey: string }): Promise<AddressDto> =>
    (await addressesApi.create(http, v.body, v.idempotencyKey)).address,
  );
export const useUpdateAddress = () =>
  useAddressMutation(async (http, v: { id: string; body: UpdateAddressRequest }): Promise<AddressDto> =>
    (await addressesApi.update(http, v.id, v.body)).address,
  );
export const useSetDefaultAddress = () => useAddressMutation((http, id: string) => addressesApi.setDefault(http, id));
export const useDeleteAddress = () => useAddressMutation((http, id: string) => addressesApi.remove(http, id));

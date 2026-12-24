import { courierAvailabilityResponseSchema, type SetCourierAvailabilityRequest } from "@delivery/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";

const PATH = "/v1/courier/me/availability";
export const AVAILABILITY_QUERY_KEY = ["courier", "availability"] as const;

export function useAvailability() {
  const { http } = useAppServices();
  return useQuery({
    queryKey: AVAILABILITY_QUERY_KEY,
    queryFn: ({ signal }) => http.request(PATH, { schema: courierAvailabilityResponseSchema, auth: true, signal }),
  });
}

/** Entrar o salir de turno. El PUT es idempotente por naturaleza: reintentar no abre otro turno. */
export function useSetAvailability() {
  const { http } = useAppServices();
  const queryClient = useQueryClient();
  return useMutation({
    // Sin red falla enseguida: un cambio de turno pausado que se aplica después sorprende al repartidor.
    networkMode: "always",
    mutationFn: (body: SetCourierAvailabilityRequest) =>
      withRetry(() => http.request(PATH, { method: "PUT", body, schema: courierAvailabilityResponseSchema, auth: true })),
    onSuccess: async (availability) => {
      await queryClient.cancelQueries({ queryKey: AVAILABILITY_QUERY_KEY });
      queryClient.setQueryData(AVAILABILITY_QUERY_KEY, availability);
    },
  });
}

import { courierCashResponseSchema } from "@delivery/shared";
import { useQuery } from "@tanstack/react-query";
import { useAppServices } from "@/shared/lib/services";

/** Saldo y movimientos del repartidor. Se consulta al abrir: cambia unos segundos después de cada entrega. */
export function useCourierCash() {
  const { http } = useAppServices();
  return useQuery({
    queryKey: ["courier", "cash"],
    refetchOnMount: "always",
    queryFn: ({ signal }) => http.request("/v1/courier/me/cash", { schema: courierCashResponseSchema, auth: true, signal }),
  });
}

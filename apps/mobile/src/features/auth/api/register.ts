import {
  currentLegalDocumentsResponseSchema,
  type RegisterCustomerRequest,
  registerCustomerResponseSchema,
} from "@delivery/shared";
import { useQuery } from "@tanstack/react-query";
import type { HttpClient } from "@/shared/api-client/http";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";

export function useCurrentLegalDocuments() {
  const { http } = useAppServices();
  return useQuery({
    queryKey: ["legal-documents", "current"],
    queryFn: ({ signal }) =>
      http.request("/v1/legal-documents/current", { schema: currentLegalDocumentsResponseSchema, signal }),
  });
}

/** Idempotente por correo en el API: reintentar con señal irregular no duplica la cuenta. */
export function registerCustomer(http: HttpClient, body: RegisterCustomerRequest) {
  return withRetry(() => http.request("/v1/auth/register", { method: "POST", body, schema: registerCustomerResponseSchema }));
}

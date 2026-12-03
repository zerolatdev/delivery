import { type MeResponse, meResponseSchema } from "@delivery/shared";
import { useQuery } from "@tanstack/react-query";
import type { HttpClient } from "@/shared/api-client/http";
import { useAppServices } from "@/shared/lib/services";

export const ME_QUERY_KEY = ["me"] as const;

export function fetchMe(http: HttpClient, signal?: AbortSignal): Promise<MeResponse> {
  return http.request("/v1/me", { schema: meResponseSchema, auth: true, signal });
}

/** La cuenta autenticada (roles, consentimientos). Solo corre con sesión. */
export function useMe(enabled: boolean) {
  const { http } = useAppServices();
  return useQuery({ queryKey: ME_QUERY_KEY, queryFn: ({ signal }) => fetchMe(http, signal), enabled });
}

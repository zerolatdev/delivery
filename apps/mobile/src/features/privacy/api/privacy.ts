import { type ConsentState, consentStateSchema, type MeResponse, personalDataExportSchema } from "@delivery/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { ME_QUERY_KEY } from "@/features/account";
import type { HttpClient } from "@/shared/api-client/http";
import { withRetry } from "@/shared/api-client/retry";
import { useAppServices } from "@/shared/lib/services";

const accepted = z.undefined();

// PUT con el mismo valor y DELETE /me son idempotentes en el servidor: se pueden reintentar.
export const privacyApi = {
  setMarketing: (http: HttpClient, granted: boolean) =>
    withRetry(() =>
      http.request("/v1/me/consents/marketing", {
        method: "PUT",
        body: { granted, source: "mobile" },
        schema: consentStateSchema,
        auth: true,
      }),
    ),
  exportData: (http: HttpClient) =>
    withRetry(() => http.request("/v1/me/data-export", { schema: personalDataExportSchema, auth: true, timeoutMs: 30_000 })),
  deleteAccount: (http: HttpClient) =>
    withRetry(() => http.request("/v1/me", { method: "DELETE", schema: accepted, auth: true })),
};

/** Cambia el consentimiento de marketing y deja GET /me al día con la respuesta. */
export function useSetMarketingConsent() {
  const { http } = useAppServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (granted: boolean) => privacyApi.setMarketing(http, granted),
    onSuccess: (consents: ConsentState) =>
      queryClient.setQueryData<MeResponse>(ME_QUERY_KEY, (me) => (me ? { ...me, consents } : me)),
  });
}

export function useExportPersonalData() {
  const { http } = useAppServices();
  return useMutation({ mutationFn: () => privacyApi.exportData(http) });
}

/** Elimina la cuenta y cierra la sesión local; la navegación vuelve a la bienvenida. */
export function useDeleteAccount() {
  const { http, session } = useAppServices();
  return useMutation({
    mutationFn: async () => {
      await privacyApi.deleteAccount(http);
      await session.signOut();
    },
  });
}

import { positionBatchResponseSchema } from "@delivery/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useAppServices } from "@/shared/lib/services";
import { createPositionReporter } from "../model/position-reporter";

const SAMPLE_MS = 15_000;
const PERMISSION_KEY = ["location-permission"] as const;

/** Permiso actual; se revisa al volver a la app (la persona pudo cambiarlo en Ajustes). */
export function useLocationPermission() {
  const { location } = useAppServices();
  return useQuery({ queryKey: PERMISSION_KEY, networkMode: "always", queryFn: () => location.foregroundPermission() });
}

export function useRequestLocation() {
  const { location } = useAppServices();
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: () => location.requestForeground(),
    onSuccess: (permission) => queryClient.setQueryData(PERMISSION_KEY, permission),
  });
}

/** Mientras esté montado y la app en primer plano (D13), envía la ubicación cada 15 s. */
export function useReportPosition(enabled: boolean) {
  const { http, location } = useAppServices();
  useEffect(() => {
    if (!enabled) return;
    const reporter = createPositionReporter({
      read: () => location.currentFix({ precise: true }),
      send: async (body) => {
        await http.request("/v1/courier/me/positions", { method: "POST", body, schema: positionBatchResponseSchema, auth: true });
      },
    });
    const tick = () => {
      // Un fallo aquí nunca interrumpe la entrega: se prueba en la siguiente lectura.
      if (AppState.currentState === "active") reporter.tick().catch(() => undefined);
    };
    tick();
    const timer = setInterval(tick, SAMPLE_MS);
    return () => clearInterval(timer);
  }, [enabled, http, location]);
}

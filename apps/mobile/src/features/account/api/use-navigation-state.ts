import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { SessionState } from "@/shared/lib/session/auth-session";
import { useAppServices } from "@/shared/lib/services";
import { type NavigationState, navigationStateOf } from "../model/navigation-state";
import { useMe } from "./me";

/** Estado de navegación de la app: sesión + cuenta. Al cerrar sesión borra la caché de datos. */
export function useNavigationState(): { state: NavigationState; retry: () => void } {
  const { session } = useAppServices();
  const queryClient = useQueryClient();
  const [sessionState, setSessionState] = useState<SessionState | "loading">("loading");

  useEffect(
    () =>
      session.onChange((next) => {
        // Datos de la cuenta anterior no quedan en memoria (LOPDP).
        if (next === "signed_out") queryClient.clear();
        setSessionState(next);
      }),
    [session, queryClient],
  );

  const me = useMe(sessionState === "signed_in");
  return { state: navigationStateOf(sessionState, me), retry: () => void me.refetch() };
}

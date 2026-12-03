import { AppState } from "react-native";
import type { AuthSession } from "./auth-session";

/** Refresca el token solo con la app en primer plano (recomendación de Supabase para React Native). */
export function connectSessionToForeground(session: AuthSession): () => void {
  session.setForeground(AppState.currentState === "active");
  const subscription = AppState.addEventListener("change", (state) => session.setForeground(state === "active"));
  return () => subscription.remove();
}

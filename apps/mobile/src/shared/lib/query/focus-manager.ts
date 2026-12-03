import { focusManager } from "@tanstack/react-query";
import { AppState } from "react-native";

/** Al volver la app a primer plano, TanStack Query refresca los datos vencidos. */
export function connectFocusManager(): () => void {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener("change", (state) => handleFocus(state === "active"));
    return () => subscription.remove();
  });
  return () => focusManager.setEventListener(() => undefined);
}

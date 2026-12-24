import { Linking } from "react-native";

/** Abre la ruta en la app de mapas del teléfono (o el navegador si no hay ninguna). */
export function openDirections(to: { lat: number; lng: number }): void {
  void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}`).catch(() => undefined);
}

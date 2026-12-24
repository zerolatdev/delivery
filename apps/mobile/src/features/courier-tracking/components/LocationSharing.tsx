import { Linking } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, Text } from "@/shared/ui";
import { useLocationPermission, useReportPosition, useRequestLocation } from "../api/location-sharing";

/**
 * Comparte la ubicación del repartidor mientras está en pantalla una entrega en curso. Explica para
 * qué antes de pedir el permiso; sin permiso la entrega sigue igual, solo que el cliente no ve el mapa.
 */
export function LocationSharing() {
  const permission = useLocationPermission();
  const request = useRequestLocation();
  useReportPosition(permission.data === "granted");

  if (!permission.data) return null;
  if (permission.data === "granted") return <Text tone="muted">{t("courier.location.sharing")}</Text>;
  const denied = permission.data === "denied";
  return (
    <Card>
      <Text variant="label">{t("courier.location.title")}</Text>
      <Text tone="muted">{t(denied ? "courier.location.denied" : "courier.location.why")}</Text>
      {denied ? (
        <Button label={t("courier.location.settings")} variant="secondary" onPress={() => void Linking.openSettings()} />
      ) : (
        <Button label={t("courier.location.share")} variant="secondary" loading={request.isPending} onPress={() => request.mutate()} />
      )}
    </Card>
  );
}

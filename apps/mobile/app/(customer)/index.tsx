import { router } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { addressErrorMessage, useAddresses } from "@/features/addresses";
import { SignOutButton } from "@/features/auth";
import { StoreList } from "@/features/catalog";
import { t } from "@/shared/lib/i18n/t";
import { Button, Screen, spacing, Text } from "@/shared/ui";

function Shortcuts() {
  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
      <Button label={t("orders.open")} variant="secondary" onPress={() => router.push("/orders")} />
      <Button label={t("addresses.open")} variant="secondary" onPress={() => router.push("/addresses")} />
      <Button label={t("privacy.open")} variant="secondary" onPress={() => router.push("/privacy")} />
      <SignOutButton />
    </View>
  );
}

/** Inicio del cliente: comercios que llegan a su dirección predeterminada. */
export default function HomeScreen() {
  const addresses = useAddresses();
  const home = addresses.data?.find((a) => a.isDefault) ?? null;

  if (addresses.isPending) return <ActivityIndicator style={{ flex: 1 }} />;
  if (!home) {
    return (
      <Screen centered>
        <Text variant="title">{t("app.name")}</Text>
        <Text tone="muted" style={{ marginTop: spacing.sm, textAlign: "center" }}>
          {addresses.isError ? t(addressErrorMessage(addresses.error)) : t("home.noAddress")}
        </Text>
        <View style={{ alignSelf: "stretch", marginTop: spacing.xl, gap: spacing.sm }}>
          {addresses.isError ? (
            <Button label={t("common.retry")} onPress={() => addresses.refetch()} />
          ) : (
            <Button label={t("addresses.add")} onPress={() => router.push("/addresses/new")} />
          )}
          <Shortcuts />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <StoreList
        point={home.location}
        onOpenStore={(id) => router.push({ pathname: "/stores/[id]", params: { id } })}
        header={
          <View style={{ marginBottom: spacing.sm }}>
            <Text variant="title">{t("catalog.stores.title")}</Text>
            <Text tone="muted">{t("home.deliverTo", { label: home.label, reference: home.reference })}</Text>
          </View>
        }
      />
      <Shortcuts />
    </Screen>
  );
}

import type { AddressDto } from "@delivery/shared";
import { useState } from "react";
import { ActivityIndicator, Alert, FlatList, StyleSheet, View } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { Button, colors, spacing, Text } from "@/shared/ui";
import { useAddresses, useDeleteAddress, useSetDefaultAddress } from "../api/addresses";
import { addressErrorMessage } from "../model/address-error";
import { displayOrder } from "../model/display-order";

export function AddressList() {
  const addresses = useAddresses();
  const setDefault = useSetDefaultAddress();
  const remove = useDeleteAddress();
  const [actionError, setActionError] = useState<unknown>(null);
  const onError = (error: unknown) => setActionError(error);

  const confirmDelete = (address: AddressDto) =>
    Alert.alert(t("addresses.delete.title"), t("addresses.delete.body", { label: address.label }), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("addresses.delete.confirm"), style: "destructive", onPress: () => remove.mutate(address.id, { onError }) },
    ]);

  if (addresses.isPending) return <ActivityIndicator style={styles.center} />;
  if (addresses.isError) {
    return (
      <View style={styles.center}>
        <Text tone="muted">{t(addressErrorMessage(addresses.error))}</Text>
        <Button label={t("common.retry")} variant="secondary" onPress={() => addresses.refetch()} />
      </View>
    );
  }

  return (
    <FlatList
      data={displayOrder(addresses.data)}
      keyExtractor={(a) => a.id}
      contentContainerStyle={{ gap: spacing.md }}
      ListHeaderComponent={actionError ? <Text style={styles.error}>{t(addressErrorMessage(actionError))}</Text> : undefined}
      ListEmptyComponent={<Text tone="muted">{t("addresses.empty")}</Text>}
      renderItem={({ item }) => (
        <View style={styles.card}>
          <Text variant="label">
            {item.label}
            {item.isDefault ? ` · ${t("addresses.default")}` : ""}
          </Text>
          <Text>{item.reference}</Text>
          {[item.street, item.neighborhood].some(Boolean) && (
            <Text tone="muted">{[item.street, item.neighborhood].filter(Boolean).join(", ")}</Text>
          )}
          {!item.inServiceArea && <Text style={styles.error}>{t("addresses.outOfCoverage")}</Text>}
          <View style={styles.actions}>
            {!item.isDefault && (
              <Button
                label={t("addresses.makeDefault")}
                variant="secondary"
                loading={setDefault.isPending && setDefault.variables === item.id}
                onPress={() => setDefault.mutate(item.id, { onError })}
              />
            )}
            <Button label={t("addresses.delete.action")} variant="secondary" onPress={() => confirmDelete(item)} />
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", gap: spacing.md },
  card: { borderWidth: 1, borderColor: colors.textMuted, borderRadius: 12, padding: spacing.md, gap: spacing.xs },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  error: { color: colors.danger },
});

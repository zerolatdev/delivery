import { useState } from "react";
import { Alert, Share, StyleSheet, Switch, View } from "react-native";
import { useMe } from "@/features/account";
import { t } from "@/shared/lib/i18n/t";
import { Button, colors, spacing, Text } from "@/shared/ui";
import { useDeleteAccount, useExportPersonalData, useSetMarketingConsent } from "../api/privacy";
import { exportFileTitle, privacyErrorMessage } from "../model/privacy-error";

/** Centro de privacidad (LOPDP): marketing, descarga de datos y eliminación de cuenta. */
export function PrivacyCenter() {
  const me = useMe(true);
  const marketing = useSetMarketingConsent();
  const exportData = useExportPersonalData();
  const deleteAccount = useDeleteAccount();
  const [error, setError] = useState<unknown>(null);
  const onError = (e: unknown) => setError(e);

  const granted = marketing.isPending ? marketing.variables : (me.data?.consents.marketing ?? false);

  const download = () =>
    exportData.mutate(undefined, {
      onError,
      onSuccess: async (data) => {
        setError(null);
        await Share.share({ title: exportFileTitle(data.exportedAt), message: JSON.stringify(data, null, 2) });
      },
    });

  const confirmDelete = () =>
    Alert.alert(t("privacy.delete.title"), t("privacy.delete.body"), [
      { text: t("privacy.delete.cancel"), style: "cancel" },
      { text: t("privacy.delete.confirm"), style: "destructive", onPress: () => deleteAccount.mutate(undefined, { onError }) },
    ]);

  return (
    <View style={styles.container}>
      {error !== null && <Text style={styles.error}>{t(privacyErrorMessage(error))}</Text>}

      <View style={styles.row}>
        <View style={styles.rowText}>
          <Text variant="label">{t("privacy.marketing.title")}</Text>
          <Text tone="muted">{t("privacy.marketing.body")}</Text>
        </View>
        <Switch
          accessibilityLabel={t("privacy.marketing.title")}
          value={granted}
          disabled={!me.data || marketing.isPending}
          onValueChange={(value) => marketing.mutate(value, { onError, onSuccess: () => setError(null) })}
        />
      </View>

      <View style={styles.section}>
        <Text variant="label">{t("privacy.export.title")}</Text>
        <Text tone="muted">{t("privacy.export.body")}</Text>
        <Button label={t("privacy.export.action")} variant="secondary" loading={exportData.isPending} onPress={download} />
      </View>

      <View style={styles.section}>
        <Text variant="label">{t("privacy.delete.title")}</Text>
        <Text tone="muted">{t("privacy.delete.body")}</Text>
        <Button label={t("privacy.delete.action")} variant="secondary" loading={deleteAccount.isPending} onPress={confirmDelete} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xl },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rowText: { flex: 1, gap: spacing.xs },
  section: { gap: spacing.sm },
  error: { color: colors.danger },
});

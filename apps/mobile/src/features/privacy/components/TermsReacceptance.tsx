import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useMe } from "@/features/account";
import { LegalDocumentView, SignOutButton } from "@/features/auth";
import { t } from "@/shared/lib/i18n/t";
import { Button, Checkbox, colors, spacing, Text } from "@/shared/ui";
import { useAcceptLegalDocuments } from "../api/privacy";
import { privacyErrorMessage } from "../model/privacy-error";

/**
 * Pantalla bloqueante: hay versiones nuevas de términos o privacidad. Para seguir usando la app hay que
 * aceptarlas (casilla no premarcada); la alternativa es cerrar sesión o, desde dentro, eliminar la cuenta.
 */
export function TermsReacceptance() {
  const me = useMe(true);
  const accept = useAcceptLegalDocuments();
  const [checked, setChecked] = useState(false);
  const pending = me.data?.consents.pendingAcceptances ?? [];

  return (
    <View style={styles.container}>
      <Text variant="title">{t("terms.reaccept.title")}</Text>
      <Text tone="muted">{t("terms.reaccept.body")}</Text>
      <ScrollView style={styles.documents} contentContainerStyle={{ gap: spacing.lg }}>
        {pending.map((doc) => (
          <View key={doc.id} style={{ gap: spacing.sm }}>
            <Text variant="label">{t(doc.kind === "terms" ? "terms.reaccept.terms" : "terms.reaccept.privacy")}</Text>
            <LegalDocumentView kind={doc.kind} />
          </View>
        ))}
      </ScrollView>
      <Checkbox label={t("terms.reaccept.checkbox")} checked={checked} onChange={setChecked} />
      {accept.isError && <Text style={styles.error}>{t(privacyErrorMessage(accept.error))}</Text>}
      <Button
        label={t("terms.reaccept.accept")}
        disabled={!checked || pending.length === 0}
        loading={accept.isPending}
        onPress={() => accept.mutate(pending.map((doc) => doc.id))}
      />
      <SignOutButton />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: spacing.md },
  documents: { flex: 1 },
  error: { color: colors.danger },
});

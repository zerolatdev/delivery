import { ScrollView, View } from "react-native";
import { SetPasswordForm, SignOutButton } from "@/features/auth";
import { t } from "@/shared/lib/i18n/t";
import { Screen, spacing, Text } from "@/shared/ui";

export default function SetPasswordScreen() {
  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text variant="title">{t("auth.setPassword.title")}</Text>
        <Text tone="muted" style={{ marginTop: spacing.sm, marginBottom: spacing.lg }}>
          {t("auth.setPassword.body")}
        </Text>
        <SetPasswordForm />
        <View style={{ marginTop: spacing.md }}>
          <SignOutButton />
        </View>
      </ScrollView>
    </Screen>
  );
}

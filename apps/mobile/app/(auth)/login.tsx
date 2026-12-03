import { ScrollView } from "react-native";
import { LoginForm } from "@/features/auth";
import { t } from "@/shared/lib/i18n/t";
import { Screen, spacing, Text } from "@/shared/ui";

export default function LoginScreen() {
  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text variant="title" style={{ marginBottom: spacing.lg }}>
          {t("auth.signIn")}
        </Text>
        <LoginForm />
      </ScrollView>
    </Screen>
  );
}

import { ScrollView } from "react-native";
import { RegisterForm } from "@/features/auth";
import { t } from "@/shared/lib/i18n/t";
import { Screen, spacing, Text } from "@/shared/ui";

export default function RegisterScreen() {
  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text variant="title" style={{ marginBottom: spacing.lg }}>
          {t("register.title")}
        </Text>
        <RegisterForm />
      </ScrollView>
    </Screen>
  );
}

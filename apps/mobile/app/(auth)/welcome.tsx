import { router } from "expo-router";
import { View } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { Button, Screen, spacing, Text } from "@/shared/ui";

export default function WelcomeScreen() {
  return (
    <Screen centered>
      <Text variant="title">{t("app.name")}</Text>
      <Text tone="muted" style={{ marginTop: spacing.sm, textAlign: "center" }}>
        {t("welcome.subtitle")}
      </Text>
      <View style={{ alignSelf: "stretch", marginTop: spacing.xl }}>
        <Button label={t("auth.createAccount")} onPress={() => router.push("/register")} />
        <View style={{ height: spacing.sm }} />
        <Button label={t("auth.signIn")} variant="secondary" onPress={() => router.push("/login")} />
      </View>
    </Screen>
  );
}

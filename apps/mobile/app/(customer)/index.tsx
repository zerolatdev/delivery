import { router } from "expo-router";
import { View } from "react-native";
import { SignOutButton } from "@/features/auth";
import { t } from "@/shared/lib/i18n/t";
import { Button, Screen, spacing, Text } from "@/shared/ui";

export default function HomeScreen() {
  return (
    <Screen centered>
      <Text variant="title">{t("app.name")}</Text>
      <Text tone="muted" style={{ marginTop: spacing.sm, textAlign: "center" }}>
        {t("home.comingSoon")}
      </Text>
      <View style={{ alignSelf: "stretch", marginTop: spacing.xl, gap: spacing.sm }}>
        <Button label={t("addresses.open")} onPress={() => router.push("/addresses")} />
        <Button label={t("privacy.open")} variant="secondary" onPress={() => router.push("/privacy")} />
        <SignOutButton />
      </View>
    </Screen>
  );
}

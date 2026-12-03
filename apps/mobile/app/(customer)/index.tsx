import { View } from "react-native";
import { SignOutButton } from "@/features/auth";
import { t } from "@/shared/lib/i18n/t";
import { Screen, spacing, Text } from "@/shared/ui";

export default function HomeScreen() {
  return (
    <Screen centered>
      <Text variant="title">{t("app.name")}</Text>
      <Text tone="muted" style={{ marginTop: spacing.sm, textAlign: "center" }}>
        {t("home.comingSoon")}
      </Text>
      <View style={{ alignSelf: "stretch", marginTop: spacing.xl }}>
        <SignOutButton />
      </View>
    </Screen>
  );
}

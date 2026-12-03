import { View } from "react-native";
import { SignOutButton } from "@/features/auth";
import { t } from "@/shared/lib/i18n/t";
import { Screen, spacing, Text } from "@/shared/ui";

export default function MerchantHomeScreen() {
  return (
    <Screen centered>
      <Text tone="muted" style={{ textAlign: "center" }}>
        {t("merchant.comingSoon")}
      </Text>
      <View style={{ alignSelf: "stretch", marginTop: spacing.xl }}>
        <SignOutButton />
      </View>
    </Screen>
  );
}

import { ScrollView, View } from "react-native";
import { SignOutButton } from "@/features/auth";
import { CourierShift } from "@/features/courier-availability";
import { t } from "@/shared/lib/i18n/t";
import { Screen, spacing, Text } from "@/shared/ui";

export default function CourierHomeScreen() {
  return (
    <Screen surface>
      <ScrollView>
        <CourierShift>
          <Text tone="muted">{t("courier.comingSoon")}</Text>
        </CourierShift>
        <View style={{ marginTop: spacing.xl }}>
          <SignOutButton />
        </View>
      </ScrollView>
    </Screen>
  );
}

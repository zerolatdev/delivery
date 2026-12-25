import { router } from "expo-router";
import { ScrollView, View } from "react-native";
import { SignOutButton } from "@/features/auth";
import { CourierShift } from "@/features/courier-availability";
import { CourierDeliveries } from "@/features/courier-deliveries";
import { t } from "@/shared/lib/i18n/t";
import { Button, Screen, spacing } from "@/shared/ui";

export default function CourierHomeScreen() {
  return (
    <Screen surface>
      <ScrollView>
        <CourierShift>
          <CourierDeliveries />
        </CourierShift>
        <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
          <Button label={t("courier.cash.title")} variant="secondary" onPress={() => router.push("/courier/cash")} />
          <SignOutButton />
        </View>
      </ScrollView>
    </Screen>
  );
}

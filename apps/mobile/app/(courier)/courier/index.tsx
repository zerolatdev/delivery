import { ScrollView, View } from "react-native";
import { SignOutButton } from "@/features/auth";
import { CourierShift } from "@/features/courier-availability";
import { CourierDeliveries } from "@/features/courier-deliveries";
import { Screen, spacing } from "@/shared/ui";

export default function CourierHomeScreen() {
  return (
    <Screen surface>
      <ScrollView>
        <CourierShift>
          <CourierDeliveries />
        </CourierShift>
        <View style={{ marginTop: spacing.xl }}>
          <SignOutButton />
        </View>
      </ScrollView>
    </Screen>
  );
}

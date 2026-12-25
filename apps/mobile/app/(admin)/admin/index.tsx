import { View } from "react-native";
import { FailedEvents } from "@/features/admin-events";
import { SignOutButton } from "@/features/auth";
import { Screen, spacing } from "@/shared/ui";

export default function AdminHomeScreen() {
  return (
    <Screen surface>
      <FailedEvents
        footer={
          <View style={{ marginTop: spacing.xl }}>
            <SignOutButton />
          </View>
        }
      />
    </Screen>
  );
}

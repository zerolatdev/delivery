import { View } from "react-native";
import { SignOutButton } from "@/features/auth";
import { MerchantInbox } from "@/features/merchant-orders";
import { Screen, spacing } from "@/shared/ui";

export default function MerchantHomeScreen() {
  return (
    <Screen surface>
      <MerchantInbox
        footer={
          <View style={{ marginTop: spacing.xl }}>
            <SignOutButton />
          </View>
        }
      />
    </Screen>
  );
}

import { router } from "expo-router";
import { View } from "react-native";
import { AddressList } from "@/features/addresses";
import { t } from "@/shared/lib/i18n/t";
import { Button, Screen, spacing, Text } from "@/shared/ui";

export default function AddressesScreen() {
  return (
    <Screen>
      <Text variant="title" style={{ marginBottom: spacing.md }}>
        {t("addresses.title")}
      </Text>
      <View style={{ marginBottom: spacing.md }}>
        <Button label={t("addresses.add")} onPress={() => router.push("/addresses/new")} />
      </View>
      <AddressList />
    </Screen>
  );
}

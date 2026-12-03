import { View } from "react-native";
import { useNavigationState } from "@/features/account";
import { SignOutButton } from "@/features/auth";
import { t } from "@/shared/lib/i18n/t";
import { Button, Screen, spacing, Text } from "@/shared/ui";

export default function UnavailableScreen() {
  const { retry } = useNavigationState();
  return (
    <Screen centered>
      <Text variant="title" style={{ textAlign: "center" }}>
        {t("account.unavailable.title")}
      </Text>
      <Text tone="muted" style={{ marginVertical: spacing.sm, textAlign: "center" }}>
        {t("account.unavailable.body")}
      </Text>
      <Button label={t("common.retry")} onPress={retry} />
      <View style={{ alignSelf: "stretch", marginTop: spacing.sm }}>
        <SignOutButton />
      </View>
    </Screen>
  );
}

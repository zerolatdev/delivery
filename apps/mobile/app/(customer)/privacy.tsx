import { PrivacyCenter } from "@/features/privacy";
import { t } from "@/shared/lib/i18n/t";
import { Screen, spacing, Text } from "@/shared/ui";

export default function PrivacyScreen() {
  return (
    <Screen>
      <Text variant="title" style={{ marginBottom: spacing.lg }}>
        {t("privacy.title")}
      </Text>
      <PrivacyCenter />
    </Screen>
  );
}

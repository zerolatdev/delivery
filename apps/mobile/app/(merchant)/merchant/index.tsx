import { t } from "@/shared/lib/i18n/t";
import { Screen, Text } from "@/shared/ui";

export default function MerchantHomeScreen() {
  return (
    <Screen centered>
      <Text tone="muted" style={{ textAlign: "center" }}>
        {t("merchant.comingSoon")}
      </Text>
    </Screen>
  );
}

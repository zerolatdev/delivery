import { AddressForm } from "@/features/addresses";
import { t } from "@/shared/lib/i18n/t";
import { Screen, spacing, Text } from "@/shared/ui";

export default function NewAddressScreen() {
  return (
    <Screen>
      <Text variant="title" style={{ marginBottom: spacing.md }}>
        {t("addresses.form.title")}
      </Text>
      <AddressForm />
    </Screen>
  );
}

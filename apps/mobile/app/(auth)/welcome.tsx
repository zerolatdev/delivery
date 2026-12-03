import { t } from "@/shared/lib/i18n/t";
import { Screen, spacing, Text } from "@/shared/ui";

// El login y el registro se agregan aquí (06#7, 06#8).
export default function WelcomeScreen() {
  return (
    <Screen centered>
      <Text variant="title">{t("app.name")}</Text>
      <Text tone="muted" style={{ marginTop: spacing.sm, textAlign: "center" }}>
        {t("welcome.subtitle")}
      </Text>
    </Screen>
  );
}

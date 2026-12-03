import * as Linking from "expo-linking";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import type { MessageKey } from "@/shared/lib/i18n/es";
import { t } from "@/shared/lib/i18n/t";
import type { CallbackResult } from "@/shared/lib/session/auth-session";
import { useAppServices } from "@/shared/lib/services";
import { Button, spacing, Text } from "@/shared/ui";

const FAILURE: Record<Exclude<CallbackResult, "ok">, MessageKey> = {
  expired: "auth.callback.expired",
  invalid: "auth.callback.invalid",
  network: "auth.error.network",
  session_exists: "auth.callback.sessionExists",
};

/** Destino de los enlaces de correo: crea la sesión y la navegación raíz decide la pantalla. */
export function AuthCallbackView() {
  const { session } = useAppServices();
  const url = Linking.useLinkingURL();
  const [failure, setFailure] = useState<MessageKey | null>(null);
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!url || handled.current === url) return; // el código es de un solo uso
    handled.current = url;
    void session.completeFromUrl(url).then((result) => {
      if (result === "ok") router.replace("/");
      else setFailure(FAILURE[result]);
    });
  }, [url, session]);

  if (!failure) {
    return (
      <View style={{ alignItems: "center", gap: spacing.md }}>
        <ActivityIndicator />
        <Text tone="muted">{t("auth.callback.checking")}</Text>
      </View>
    );
  }
  return (
    <View style={{ alignSelf: "stretch", gap: spacing.md }}>
      <Text style={{ textAlign: "center" }}>{t(failure)}</Text>
      <Button label={t("auth.backToStart")} variant="secondary" onPress={() => router.replace("/")} />
    </View>
  );
}

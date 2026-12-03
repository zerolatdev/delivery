import { useState } from "react";
import { View } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { useAppServices } from "@/shared/lib/services";
import { Button, spacing, Text, TextField } from "@/shared/ui";
import { authRedirectUrl } from "../api/auth-redirect";
import { type LoginFormErrors, normalizeEmail, signInErrorKey, validateLoginForm } from "../model/login-form";

/** Al iniciar sesión, la navegación raíz lleva sola al área del rol. */
export function LoginForm() {
  const { session } = useAppServices();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginFormErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<"signIn" | "reset" | null>(null);

  async function signIn() {
    const found = validateLoginForm({ email, password });
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length > 0) return;
    setBusy("signIn");
    const errorKey = signInErrorKey(await session.signIn(normalizeEmail(email), password));
    setBusy(null);
    if (errorKey) setMessage(t(errorKey));
  }

  async function forgotPassword() {
    const { email: emailError } = validateLoginForm({ email, password: "-" });
    setErrors(emailError ? { email: emailError } : {});
    setMessage(null);
    if (emailError) return;
    setBusy("reset");
    const result = await session.requestPasswordReset(normalizeEmail(email), authRedirectUrl());
    setBusy(null);
    setMessage(t(result === "ok" ? "auth.resetSent" : "auth.error.network"));
  }

  return (
    <View>
      <TextField
        label={t("auth.email")}
        value={email}
        onChangeText={setEmail}
        error={errors.email && t(errors.email)}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <TextField
        label={t("auth.password")}
        value={password}
        onChangeText={setPassword}
        error={errors.password && t(errors.password)}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
      />
      {message ? (
        <Text accessibilityLiveRegion="polite" style={{ marginBottom: spacing.md }}>
          {message}
        </Text>
      ) : null}
      <Button label={t("auth.signIn")} onPress={signIn} loading={busy === "signIn"} disabled={busy !== null} />
      <View style={{ height: spacing.sm }} />
      <Button
        label={t("auth.forgotPassword")}
        variant="secondary"
        onPress={forgotPassword}
        loading={busy === "reset"}
        disabled={busy !== null}
      />
    </View>
  );
}

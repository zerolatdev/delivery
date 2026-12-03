import { useEffect, useState } from "react";
import { View } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { useAppServices } from "@/shared/lib/services";
import { Button, spacing, Text, TextField } from "@/shared/ui";
import { type SetPasswordErrors, setPasswordErrorKey, validateSetPasswordForm } from "../model/set-password-form";

/** Al guardar, la sesión sale de password_required y la navegación raíz entra al área del rol. */
export function SetPasswordForm() {
  const { session } = useAppServices();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<SetPasswordErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState<string | null>(null);

  // Muestra la cuenta: si alguien envió un enlace de su propia cuenta, la persona lo nota.
  useEffect(() => {
    void session.currentEmail().then(setEmail);
  }, [session]);

  async function save() {
    const found = validateSetPasswordForm({ password, confirmation });
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    const errorKey = setPasswordErrorKey(await session.setPassword(password));
    setBusy(false);
    if (errorKey) setMessage(t(errorKey));
  }

  return (
    <View>
      {email ? <Text style={{ marginBottom: spacing.md }}>{t("auth.setPassword.account", { email })}</Text> : null}
      <TextField
        label={t("auth.password")}
        value={password}
        onChangeText={setPassword}
        error={errors.password && t(errors.password)}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <TextField
        label={t("auth.passwordConfirm")}
        value={confirmation}
        onChangeText={setConfirmation}
        error={errors.confirmation && t(errors.confirmation)}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      {message ? <Text style={{ marginBottom: spacing.md }}>{message}</Text> : null}
      <Button label={t("auth.setPassword.save")} onPress={save} loading={busy} />
    </View>
  );
}

import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { ApiError, problemCode } from "@/shared/api-client/errors";
import { t } from "@/shared/lib/i18n/t";
import { useAppServices } from "@/shared/lib/services";
import { Button, Checkbox, spacing, Text, TextField } from "@/shared/ui";
import { registerCustomer, useCurrentLegalDocuments } from "../api/register";
import { normalizeEmail } from "../model/login-form";
import { type RegisterErrors, registerFailure, validateRegisterForm } from "../model/register-form";

/** Registro sin contraseña (#29): la persona la crea al abrir el enlace del correo. */
export function RegisterForm() {
  const { http } = useAppServices();
  const legal = useCurrentLegalDocuments();
  const [form, setForm] = useState({ email: "", fullName: "", phone: "", acceptLegal: false, marketingOptIn: false });
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const update = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function submit() {
    const found = validateRegisterForm(form);
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length > 0 || !legal.data) return;
    setBusy(true);
    const email = normalizeEmail(form.email);
    try {
      await registerCustomer(http, {
        email,
        fullName: form.fullName.trim(),
        phone: form.phone,
        // Los ids que la persona vio: si cambiaron, el API responde LEGAL_DOCUMENT_OUTDATED.
        acceptedDocumentIds: legal.data.documents.map((d) => d.id),
        marketingOptIn: form.marketingOptIn,
        source: "mobile",
      });
      setSentTo(email);
    } catch (error) {
      const failure = registerFailure(error instanceof ApiError ? error.status : null, problemCode(error));
      if (failure.field) setErrors({ [failure.field]: failure.message });
      else setMessage(t(failure.message));
      if (failure.reloadLegal) {
        update({ acceptLegal: false });
        void legal.refetch();
      }
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <View style={{ gap: spacing.sm }}>
        <Text variant="title">{t("register.checkEmail.title")}</Text>
        <Text>{t("register.checkEmail.body", { email: sentTo })}</Text>
      </View>
    );
  }
  if (legal.isPending) return <ActivityIndicator />;
  if (legal.isError) {
    return (
      <View style={{ gap: spacing.md }}>
        <Text>{t("register.error.legalLoad")}</Text>
        <Button label={t("common.retry")} onPress={() => void legal.refetch()} />
      </View>
    );
  }

  return (
    <View>
      <TextField
        label={t("auth.email")}
        value={form.email}
        onChangeText={(email) => update({ email })}
        error={errors.email && t(errors.email)}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <TextField
        label={t("register.fullName")}
        value={form.fullName}
        onChangeText={(fullName) => update({ fullName })}
        error={errors.fullName && t(errors.fullName)}
        autoComplete="name"
        textContentType="name"
      />
      <TextField
        label={t("register.phone")}
        value={form.phone}
        onChangeText={(phone) => update({ phone })}
        error={errors.phone && t(errors.phone)}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.sm }}>
        <Button label={t("register.readTerms")} variant="secondary" onPress={() => router.push("/legal/terms")} />
        <Button label={t("register.readPrivacy")} variant="secondary" onPress={() => router.push("/legal/privacy_policy")} />
      </View>
      <Checkbox
        label={t("register.acceptLegal")}
        checked={form.acceptLegal}
        onChange={(acceptLegal) => update({ acceptLegal })}
        error={errors.acceptLegal && t(errors.acceptLegal)}
      />
      <Checkbox
        label={t("register.marketing")}
        checked={form.marketingOptIn}
        onChange={(marketingOptIn) => update({ marketingOptIn })}
      />
      {message ? (
        <Text accessibilityLiveRegion="polite" style={{ marginBottom: spacing.md }}>
          {message}
        </Text>
      ) : null}
      <Button label={t("register.submit")} onPress={submit} loading={busy} />
    </View>
  );
}

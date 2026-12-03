import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { newIdempotencyKey } from "@/shared/lib/idempotency";
import { t } from "@/shared/lib/i18n/t";
import { useAppServices } from "@/shared/lib/services";
import { Button, colors, type LatLng, PinMap, spacing, Text, TextField } from "@/shared/ui";
import { useCreateAddress, useServiceAreas } from "../api/addresses";
import { addressErrorMessage } from "../model/address-error";
import {
  type AddressFormErrors,
  type AddressFormValues,
  toCreateRequest,
  toMapAreas,
  validateAddressForm,
  ZUMBA_CENTER,
} from "../model/address-form";

const FIELD_ERROR = {
  required: "addresses.form.required",
  tooShort: "addresses.error.invalid",
} as const;

export function AddressForm() {
  const { location } = useAppServices();
  const create = useCreateAddress();
  const areas = useServiceAreas();
  // Una clave por intento lógico: los reintentos de red y los toques repetidos reutilizan la misma.
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [values, setValues] = useState<AddressFormValues>({
    label: "",
    reference: "",
    street: "",
    neighborhood: "",
    location: ZUMBA_CENTER,
  });
  const [errors, setErrors] = useState<AddressFormErrors>({});
  const [recenterTo, setRecenterTo] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationHint, setLocationHint] = useState<"denied" | "unavailable" | null>(null);
  const mapAreas = useMemo(() => toMapAreas(areas.data ?? []), [areas.data]);

  const set = (field: keyof Omit<AddressFormValues, "location">) => (text: string) => {
    setValues((v) => ({ ...v, [field]: text }));
    setIdempotencyKey(newIdempotencyKey()); // otros datos = otro intento
  };

  const useMyLocation = async () => {
    setLocating(true);
    setLocationHint(null);
    try {
      if ((await location.requestForeground()) !== "granted") return setLocationHint("denied");
      const fix = await location.currentFix();
      if (!fix) return setLocationHint("unavailable");
      setRecenterTo({ lat: fix.latitude, lng: fix.longitude });
    } finally {
      setLocating(false);
    }
  };

  const submit = () => {
    const found = validateAddressForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    create.mutate({ body: toCreateRequest(values), idempotencyKey }, { onSuccess: () => router.back() });
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text tone="muted">{t("addresses.form.pinHint")}</Text>
      <PinMap
        initialCenter={ZUMBA_CENTER}
        recenterTo={recenterTo}
        areas={mapAreas}
        onCenterChange={(center) => {
          setValues((v) => ({ ...v, location: center }));
          setIdempotencyKey(newIdempotencyKey());
        }}
      />
      <Button label={t("addresses.form.useMyLocation")} variant="secondary" loading={locating} onPress={useMyLocation} />
      {locationHint && <Text tone="muted">{t(`addresses.form.location.${locationHint}`)}</Text>}
      <TextField label={t("addresses.form.label")} placeholder={t("addresses.form.labelPlaceholder")} value={values.label} onChangeText={set("label")} maxLength={30} error={errors.label && t(FIELD_ERROR[errors.label])} />
      <TextField label={t("addresses.form.reference")} placeholder={t("addresses.form.referencePlaceholder")} value={values.reference} onChangeText={set("reference")} maxLength={200} multiline error={errors.reference && t(FIELD_ERROR[errors.reference])} />
      <TextField label={t("addresses.form.street")} value={values.street} onChangeText={set("street")} maxLength={100} />
      <TextField label={t("addresses.form.neighborhood")} value={values.neighborhood} onChangeText={set("neighborhood")} maxLength={100} />
      {create.isError && <Text style={{ color: colors.danger }}>{t(addressErrorMessage(create.error))}</Text>}
      <Button label={t("addresses.form.save")} loading={create.isPending} onPress={submit} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { gap: spacing.md, paddingBottom: spacing.xl } });

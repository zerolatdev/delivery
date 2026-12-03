import { useState } from "react";
import { t } from "@/shared/lib/i18n/t";
import { useAppServices } from "@/shared/lib/services";
import { Button } from "@/shared/ui";

/** Cierra la sesión del teléfono (funciona sin red); la navegación vuelve a la bienvenida. */
export function SignOutButton() {
  const { session } = useAppServices();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      label={t("auth.signOut")}
      variant="secondary"
      loading={busy}
      onPress={async () => {
        setBusy(true);
        await session.signOut();
      }}
    />
  );
}

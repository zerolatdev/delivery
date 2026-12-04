import { router } from "expo-router";
import { Alert } from "react-native";
import { useCartStore } from "@/features/cart";
import { CheckoutView } from "@/features/checkout";
import { t } from "@/shared/lib/i18n/t";
import { Screen } from "@/shared/ui";

export default function CheckoutScreen() {
  const clear = useCartStore((s) => s.clear);
  return (
    <Screen surface>
      <CheckoutView
        onChangeAddress={() => router.push("/addresses/new")}
        onPlaced={() => {
          clear();
          // La pantalla de seguimiento llega en 03#22; por ahora se vuelve al inicio.
          Alert.alert(t("checkout.placed.title"), t("checkout.placed.body"));
          router.replace("/");
        }}
      />
    </Screen>
  );
}

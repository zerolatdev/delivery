import { router } from "expo-router";
import { useCartStore } from "@/features/cart";
import { CheckoutView } from "@/features/checkout";
import { Screen } from "@/shared/ui";

export default function CheckoutScreen() {
  const clear = useCartStore((s) => s.clear);
  return (
    <Screen surface>
      <CheckoutView
        onChangeAddress={() => router.push("/addresses/new")}
        onPlaced={(order) => {
          clear();
          router.replace(`/orders/${order.id}`);
        }}
      />
    </Screen>
  );
}

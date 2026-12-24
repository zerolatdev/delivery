import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { OrderTracking } from "@/features/orders";
import { Screen } from "@/shared/ui";

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const focused = useIsFocused();
  if (!id) return <Screen>{null}</Screen>;
  return (
    <Screen surface>
      <OrderTracking orderId={id} focused={focused} onOpenStore={(storeId) => router.replace(`/stores/${storeId}`)} />
    </Screen>
  );
}

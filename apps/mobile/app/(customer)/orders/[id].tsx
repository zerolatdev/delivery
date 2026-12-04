import { router, useLocalSearchParams } from "expo-router";
import { OrderTracking } from "@/features/orders";
import { Screen } from "@/shared/ui";

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!id) return <Screen>{null}</Screen>;
  return (
    <Screen surface>
      <OrderTracking orderId={id} onOpenStore={(storeId) => router.replace(`/stores/${storeId}`)} />
    </Screen>
  );
}

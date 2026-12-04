import { router } from "expo-router";
import { MyOrders } from "@/features/orders";
import { Screen } from "@/shared/ui";

export default function MyOrdersScreen() {
  return (
    <Screen surface>
      <MyOrders onOpenOrder={(id) => router.push({ pathname: "/orders/[id]", params: { id } })} />
    </Screen>
  );
}

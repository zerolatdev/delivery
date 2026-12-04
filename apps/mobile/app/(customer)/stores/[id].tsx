import type { MenuProductDto } from "@delivery/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AddToCartSheet, CartBar } from "@/features/cart";
import { StoreMenu } from "@/features/catalog";
import { Screen } from "@/shared/ui";

export default function StoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [picking, setPicking] = useState<{ store: { id: string; name: string }; product: MenuProductDto } | null>(null);
  if (!id) return <Screen>{null}</Screen>;
  return (
    <Screen>
      <StoreMenu storeId={id} onSelectProduct={(store, product) => setPicking({ store, product })} />
      <CartBar onPress={() => router.push("/checkout")} />
      <AddToCartSheet store={picking?.store ?? { id, name: "" }} product={picking?.product ?? null} onClose={() => setPicking(null)} />
    </Screen>
  );
}

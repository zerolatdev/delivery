import { useLocalSearchParams } from "expo-router";
import { StoreMenu } from "@/features/catalog";
import { Screen } from "@/shared/ui";

export default function StoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Screen>{id ? <StoreMenu storeId={id} /> : null}</Screen>;
}

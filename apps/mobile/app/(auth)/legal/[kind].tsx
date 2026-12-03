import { useLocalSearchParams } from "expo-router";
import { ScrollView } from "react-native";
import { LegalDocumentView } from "@/features/auth";
import { Screen } from "@/shared/ui";

export default function LegalDocumentScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  return (
    <Screen>
      <ScrollView>
        <LegalDocumentView kind={kind} />
      </ScrollView>
    </Screen>
  );
}

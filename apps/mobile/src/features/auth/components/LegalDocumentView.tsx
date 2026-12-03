import { type LegalDocumentKind, legalDocumentKindSchema } from "@delivery/shared";
import { ActivityIndicator } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { Text } from "@/shared/ui";
import { useCurrentLegalDocuments } from "../api/register";

/** Texto vigente de un documento legal: el mismo que se acepta al registrarse (misma consulta). */
export function LegalDocumentView({ kind }: { kind: string }) {
  const legal = useCurrentLegalDocuments();
  const parsed = legalDocumentKindSchema.safeParse(kind);
  if (legal.isPending) return <ActivityIndicator />;
  const doc = parsed.success ? legal.data?.documents.find((d) => d.kind === (parsed.data as LegalDocumentKind)) : undefined;
  if (!doc) return <Text>{t("register.error.legalLoad")}</Text>;
  return <Text>{doc.content}</Text>;
}

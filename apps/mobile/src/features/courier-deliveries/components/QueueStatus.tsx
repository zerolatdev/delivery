import { StyleSheet, View } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { useOutboxEntries } from "@/shared/lib/outbox/use-outbox-entries";
import { useAppServices } from "@/shared/lib/services";
import { Button, Card, Notice, spacing } from "@/shared/ui";
import { queueIssues, waitingCount } from "../model/delivery-step";

/** Lo que falta por enviar y lo que el servidor rechazó, para reintentar o descartar. */
export function QueueStatus() {
  const { outbox } = useAppServices();
  const entries = useOutboxEntries();
  const waiting = waitingCount(entries);
  return (
    <>
      {waiting > 0 && <Notice tone="warning" message={t(waiting === 1 ? "courier.queue.waitingOne" : "courier.queue.waiting", { count: waiting })} />}
      {queueIssues(entries).map((issue) => (
        <Card key={issue.id}>
          <Notice message={t(issue.message)} />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label={t("courier.queue.discard")} variant="secondary" onPress={() => void outbox.discard(issue.id)} />
            </View>
            <View style={styles.flex}>
              <Button label={t("common.retry")} onPress={() => void outbox.retry(issue.id)} />
            </View>
          </View>
        </Card>
      ))}
    </>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, row: { flexDirection: "row", gap: spacing.sm } });

import type { FailedEvent } from "@delivery/shared";
import type { ReactElement } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { clockTime, shortDate } from "@/features/orders";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, Notice, spacing, StatusPill, Text } from "@/shared/ui";
import { useFailedEvents, useRetryEvents } from "../api/failed-events";
import { eventsSummary, eventSubject, eventTitle } from "../model/event-text";

const when = (iso: string) => `${shortDate(iso)} · ${clockTime(iso)}`;

/** «Eventos con error»: lo que el sistema no pudo procesar, con su motivo y un botón para reintentarlo. */
export function FailedEvents({ footer }: { footer?: ReactElement }) {
  const query = useFailedEvents();
  const retry = useRetryEvents();
  const data = query.data;
  return (
    <FlatList
      data={data?.events ?? []}
      keyExtractor={(e) => e.id}
      contentContainerStyle={styles.gap}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
      ListHeaderComponent={
        <View style={styles.gap}>
          <Text variant="title">{t("admin.events.title")}</Text>
          {query.isPending && <ActivityIndicator />}
          {query.isError && <Notice message={t("admin.events.error.load")} />}
          {data && <Text tone="muted">{eventsSummary(data)}</Text>}
          {retry.isError && <Notice message={t("admin.events.error.retry")} />}
          {data && data.failedCount > 1 && (
            <Button
              label={t("admin.events.retryAll", { count: data.failedCount })}
              loading={retry.isPending && retry.variables === null}
              disabled={retry.isPending}
              onPress={() => retry.mutate(null)}
            />
          )}
        </View>
      }
      ListFooterComponent={footer}
      renderItem={({ item }) => (
        <EventCard
          event={item}
          loading={retry.isPending && retry.variables === item.id}
          disabled={retry.isPending}
          onRetry={() => retry.mutate(item.id)}
        />
      )}
    />
  );
}

function EventCard({ event: e, loading, disabled, onRetry }: { event: FailedEvent; loading: boolean; disabled: boolean; onRetry: () => void }) {
  const failed = e.status === "failed";
  return (
    <Card>
      <StatusPill label={t(failed ? "admin.events.failed" : "admin.events.retrying")} tone={failed ? "danger" : "warning"} />
      <Text variant="label">{eventTitle(e.type)}</Text>
      <Text selectable>{eventSubject(e)}</Text>
      <Text tone="muted">{t("admin.events.attempts", { when: when(e.occurredAt), count: e.attempts })}</Text>
      {e.nextAttemptAt && <Text tone="muted">{t("admin.events.next", { when: when(e.nextAttemptAt) })}</Text>}
      {e.lastError && (
        <Text selectable tone="muted">
          {e.lastError}
        </Text>
      )}
      <Button label={t("admin.events.retry")} variant="secondary" loading={loading} disabled={disabled} onPress={onRetry} />
    </Card>
  );
}

const styles = StyleSheet.create({ gap: { gap: spacing.md, paddingBottom: spacing.md } });

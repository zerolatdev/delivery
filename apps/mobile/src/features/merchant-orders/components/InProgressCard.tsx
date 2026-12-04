import type { MerchantCancelOrderRequest } from "@delivery/shared";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from "react-native";
import { formatMoney } from "@/features/catalog";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, colors, Notice, spacing, StatusPill, Text } from "@/shared/ui";
import { useMerchantOrder } from "../api/merchant-orders";
import { readiness } from "../model/timing";
import { useNow, useOrderActions } from "./use-order-actions";

const CANCEL_REASONS: readonly MerchantCancelOrderRequest["reasonCode"][] = ["OUT_OF_STOCK", "STORE_ISSUE"];

/** Pedido aceptado o listo: cuánto falta (o cuánto va de atraso), «Marcar listo» y cancelar si el API lo permite. */
export function InProgressCard({ orderId }: { orderId: string }) {
  const order = useMerchantOrder(orderId);
  const now = useNow(30_000);
  const [cancelling, setCancelling] = useState(false);
  const { run, mutation, gone } = useOrderActions(orderId, () => setCancelling(false));

  if (order.isPending) return <ActivityIndicator />;
  if (order.isError) return <Notice message={t("merchant.orders.error.load")} />;
  const o = order.data;
  const timing = o.status === "ACCEPTED" && o.estimatedReadyAt ? readiness(o.estimatedReadyAt, now) : null;
  const items = o.lines.reduce((n, l) => n + l.quantity, 0);

  return (
    <Card>
      <View style={styles.row}>
        <Text variant="label" style={styles.flex}>{`#${o.id.slice(-4).toUpperCase()}`}</Text>
        {timing ? (
          <StatusPill
            label={t(timing.late ? "merchant.orders.late" : "merchant.orders.readyIn", { minutes: timing.minutes })}
            tone={timing.late ? "danger" : "neutral"}
          />
        ) : (
          o.status === "READY_FOR_PICKUP" && <StatusPill label={t("merchant.orders.waitingCourier")} tone="success" />
        )}
      </View>
      <Text tone="muted">{t("merchant.orders.summary", { count: items, total: formatMoney(o.pricing.total.cents) })}</Text>
      {o.lines.map((l, i) => (
        <Text key={`${l.productId}-${i}`}>{`${l.quantity}× ${l.name}${l.options.length ? ` · ${l.options.map((x) => x.name).join(", ")}` : ""}`}</Text>
      ))}
      {mutation.isError && <Notice message={t(gone ? "merchant.orders.error.changed" : "merchant.orders.error.action")} />}
      {o.allowedActions.includes("mark_ready") && (
        <Button label={t("merchant.orders.markReady")} variant="success" loading={mutation.isPending && !cancelling} onPress={() => run({ kind: "ready" })} />
      )}
      {o.allowedActions.includes("merchant_cancel") && (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setCancelling(true)} style={styles.link}>
          <Text variant="label" style={{ color: colors.danger }}>
            {t("merchant.orders.cancel")}
          </Text>
        </Pressable>
      )}

      <Modal visible={cancelling} transparent animationType="fade" onRequestClose={() => setCancelling(false)}>
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text variant="title">{t("merchant.orders.cancelTitle")}</Text>
            <Text tone="muted">{t("merchant.orders.cancelBody")}</Text>
            {CANCEL_REASONS.map((r) => (
              <Button
                key={r}
                label={t(`merchant.orders.cancelReason.${r}`)}
                variant="secondary"
                loading={mutation.isPending}
                onPress={() => run({ kind: "cancel", body: { reasonCode: r } })}
              />
            ))}
            <Button label={t("merchant.orders.keep")} variant="secondary" onPress={() => setCancelling(false)} />
          </View>
        </View>
      </Modal>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  link: { alignSelf: "center", paddingVertical: spacing.sm },
  backdrop: { flex: 1, justifyContent: "center", padding: spacing.lg, backgroundColor: "rgba(0,0,0,0.4)" },
  dialog: { gap: spacing.sm, padding: spacing.lg, borderRadius: 16, backgroundColor: colors.background },
});

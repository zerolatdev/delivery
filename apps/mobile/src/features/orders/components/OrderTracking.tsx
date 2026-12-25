import type { CancelOrderRequest, OrderDto } from "@delivery/shared";
import { useRef, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, View } from "react-native";
import { ApiError } from "@/shared/api-client/errors";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";
import { newIdempotencyKey } from "@/shared/lib/idempotency";
import { Button, Card, Chip, colors, Notice, radius, spacing, StatusPill, type StatusTone, Text } from "@/shared/ui";
import { useCancelOrder, useOrder } from "../api/orders";
import { clockTime, orderProgress } from "../model/order-progress";
import { CourierTracking } from "./CourierTracking";

const CANCEL_REASONS: readonly CancelOrderRequest["reasonCode"][] = ["CHANGED_MIND", "ORDERED_BY_MISTAKE", "TAKING_TOO_LONG", "OTHER"];

export interface OrderTrackingProps {
  orderId: string;
  /** La pantalla está a la vista: solo entonces se consulta al repartidor. */
  focused: boolean;
  /** «Ver el menú de nuevo» tras un rechazo o cancelación. */
  onOpenStore: (storeId: string) => void;
}

/** Seguimiento del pedido para el cliente (mockup «Cliente-Seguimiento»). */
export function OrderTracking({ orderId, focused, onOpenStore }: OrderTrackingProps) {
  const order = useOrder(orderId);
  const [cancelling, setCancelling] = useState(false);

  if (order.isPending) return <ActivityIndicator style={styles.center} />;
  if (order.isError) {
    const missing = order.error instanceof ApiError && order.error.status === 404;
    return (
      <View style={styles.gap}>
        <Notice message={t(missing ? "orders.error.notFound" : "orders.error.load")} />
        {!missing && <Button label={t("common.retry")} variant="secondary" onPress={() => void order.refetch()} />}
      </View>
    );
  }

  const o = order.data;
  const progress = orderProgress(o);
  const tone: StatusTone = progress.closed ? "danger" : o.status === "DELIVERED" ? "success" : "brand";
  const change = o.cashChangeFor ? o.cashChangeFor.cents - o.pricing.total.cents : 0;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.gapSm}>
        <StatusPill label={t(`orders.status.${o.status}`)} tone={tone} />
        <Text variant="title">{t(progress.headline, { store: o.storeName })}</Text>
        <Text tone="muted">{t("orders.number", { code: o.id.slice(-4).toUpperCase(), store: o.storeName })}</Text>
        {o.status === "PLACED" && o.merchantResponseDueAt && (
          <Text tone="muted">{t("orders.respondsBy", { time: clockTime(o.merchantResponseDueAt) })}</Text>
        )}
        {o.status === "ACCEPTED" && o.estimatedReadyAt && <Text tone="muted">{t("orders.readyAround", { time: clockTime(o.estimatedReadyAt) })}</Text>}
      </View>

      {!progress.closed && o.status !== "DELIVERED" && <CourierTracking order={o} focused={focused} />}

      {progress.closed ? (
        <Card>
          <Text variant="label">{t(progress.reason ?? "orders.reason.none")}</Text>
          <Text tone="muted">{t("orders.noCharge")}</Text>
          <Button label={t("orders.openStore")} onPress={() => onOpenStore(o.storeId)} />
        </Card>
      ) : (
        <Card>
          {progress.steps.map((step, i) => (
            <View key={step.label} style={styles.step}>
              <View style={styles.rail}>
                <View style={[styles.dot, step.done && styles.dotDone]} />
                {i < progress.steps.length - 1 && <View style={[styles.line, step.done && styles.lineDone]} />}
              </View>
              <Text variant={step.done ? "label" : "body"} tone={step.done ? "default" : "muted"} style={styles.flex}>
                {t(step.label)}
              </Text>
              {step.at && <Text tone="muted">{clockTime(step.at)}</Text>}
            </View>
          ))}
        </Card>
      )}

      {!progress.closed && (
        <Notice
          tone="brand"
          message={
            o.cashChangeFor
              ? t("orders.cashWithChange", { cash: formatMoney(o.cashChangeFor.cents), change: formatMoney(change) })
              : t("orders.cashExact", { total: formatMoney(o.pricing.total.cents) })
          }
        />
      )}

      <Card>
        {o.lines.map((l, i) => (
          <View key={`${l.productId}-${i}`} style={styles.row}>
            <Text variant="label">{`${l.quantity}×`}</Text>
            <View style={styles.flex}>
              <Text>{l.name}</Text>
              {l.options.length > 0 && <Text tone="muted">{l.options.map((x) => x.name).join(", ")}</Text>}
            </View>
            <Text>{formatMoney(l.lineTotal.cents)}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <Row label={t("checkout.subtotal")} cents={o.pricing.subtotal.cents} />
        <Row label={t("checkout.deliveryFee")} cents={o.pricing.deliveryFee.cents} />
        <Row label={t("checkout.total")} cents={o.pricing.total.cents} strong />
      </Card>

      <Card>
        <Text variant="label">{o.deliveryAddress.label}</Text>
        <Text tone="muted">{o.deliveryAddress.reference}</Text>
        {o.customerNote && <Text tone="muted">{t("orders.note", { note: o.customerNote })}</Text>}
      </Card>

      {o.allowedActions.includes("cancel") && <Button label={t("orders.cancel.open")} variant="secondary" onPress={() => setCancelling(true)} />}
      {cancelling && <CancelDialog order={o} onClose={() => setCancelling(false)} />}
    </ScrollView>
  );
}

function CancelDialog({ order, onClose }: { order: OrderDto; onClose: () => void }) {
  const cancel = useCancelOrder(order.id);
  const [reason, setReason] = useState<CancelOrderRequest["reasonCode"] | null>(null);
  const keyRef = useRef<string | null>(null);

  function submit() {
    if (!reason) return;
    keyRef.current ??= newIdempotencyKey();
    cancel.mutate({ body: { reasonCode: reason }, idempotencyKey: keyRef.current }, { onSuccess: onClose });
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text variant="title">{t("orders.cancel.title")}</Text>
          <Text tone="muted">{t("orders.cancel.body")}</Text>
          <View accessibilityRole="radiogroup" style={styles.chips}>
            {CANCEL_REASONS.map((r) => (
              <Chip key={r} label={t(`orders.cancel.reason.${r}`)} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </View>
          {cancel.isError && (
            <Notice message={t(cancel.error instanceof ApiError && cancel.error.status === 409 ? "orders.cancel.tooLate" : "orders.cancel.failed")} />
          )}
          <Button label={t("orders.cancel.confirm")} disabled={!reason} loading={cancel.isPending} onPress={submit} />
          <Button label={t("orders.cancel.keep")} variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, cents, strong = false }: { label: string; cents: number; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text variant={strong ? "label" : "body"} style={styles.flex}>
        {label}
      </Text>
      <Text variant={strong ? "label" : "body"}>{formatMoney(cents)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center" },
  gap: { gap: spacing.md },
  gapSm: { gap: spacing.xs },
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  step: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, minHeight: 40 },
  rail: { alignItems: "center", width: 16, alignSelf: "stretch" },
  dot: { width: 14, height: 14, marginTop: 4, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.textMuted, backgroundColor: colors.background },
  dotDone: { borderColor: colors.primary, backgroundColor: colors.primary },
  line: { flex: 1, width: 2, backgroundColor: colors.border },
  lineDone: { backgroundColor: colors.primary },
  divider: { height: 1, backgroundColor: colors.border },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  backdrop: { flex: 1, justifyContent: "center", padding: spacing.lg, backgroundColor: "rgba(0,0,0,0.4)" },
  dialog: { gap: spacing.md, padding: spacing.lg, borderRadius: 16, backgroundColor: colors.background },
});

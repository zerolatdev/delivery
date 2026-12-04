import type { RejectOrderRequest } from "@delivery/shared";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, StyleSheet, View } from "react-native";
import { formatMoney } from "@/features/catalog";
import { ApiError } from "@/shared/api-client/errors";
import { t } from "@/shared/lib/i18n/t";
import { newIdempotencyKey } from "@/shared/lib/idempotency";
import { Button, Card, Chip, colors, Notice, spacing, StatusPill, Text } from "@/shared/ui";
import { type MerchantAction, useMerchantAction, useMerchantOrder } from "../api/merchant-orders";
import { countdown, PREP_OPTIONS } from "../model/timing";

const REJECT_REASONS: readonly RejectOrderRequest["reasonCode"][] = ["TOO_BUSY", "OUT_OF_STOCK", "CLOSING_SOON", "OTHER"];

function useNow(everyMs: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** Pedido por aceptar: qué lleva, cuánto paga y cuánto queda para responder. */
export function NewOrderCard({ orderId }: { orderId: string }) {
  const order = useMerchantOrder(orderId);
  const action = useMerchantAction(orderId);
  const now = useNow(1000);
  const [prep, setPrep] = useState<number>(20);
  const [rejecting, setRejecting] = useState(false);
  const keyRef = useRef<string | null>(null);

  if (order.isPending) return <ActivityIndicator />;
  if (order.isError) return <Notice message={t("merchant.orders.error.load")} />;
  const o = order.data;
  const left = o.merchantResponseDueAt ? countdown(o.merchantResponseDueAt, now) : null;

  function run(next: MerchantAction) {
    keyRef.current ??= newIdempotencyKey();
    action.mutate(
      { action: next, idempotencyKey: keyRef.current },
      {
        onSuccess: () => {
          keyRef.current = null;
          setRejecting(false);
        },
        onError: (error) => {
          if (!(error instanceof ApiError && error.transient)) keyRef.current = null;
        },
      },
    );
  }

  const gone = action.error instanceof ApiError && (action.error.status === 409 || action.error.status === 404);
  return (
    <Card>
      <View style={styles.row}>
        <Text variant="label" style={styles.flex}>{`#${o.id.slice(-4).toUpperCase()}`}</Text>
        <StatusPill label={left ? t("merchant.orders.respondIn", { time: left }) : t("merchant.orders.expired")} tone={left ? "warning" : "danger"} />
      </View>
      {o.lines.map((l, i) => (
        <Text key={`${l.productId}-${i}`}>{`${l.quantity}× ${l.name}${l.options.length ? ` · ${l.options.map((x) => x.name).join(", ")}` : ""}`}</Text>
      ))}
      {o.customerNote && <Text tone="muted">{t("orders.note", { note: o.customerNote })}</Text>}
      <View style={styles.row}>
        <Text tone="muted" style={styles.flex}>
          {o.cashChangeFor ? t("merchant.orders.cashWith", { cash: formatMoney(o.cashChangeFor.cents) }) : t("merchant.orders.cashExact")}
        </Text>
        <Text variant="label">{formatMoney(o.pricing.total.cents)}</Text>
      </View>
      <Text variant="label">{t("merchant.orders.prepQuestion")}</Text>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {PREP_OPTIONS.map((m) => (
          <Chip key={m} label={t("merchant.orders.minutes", { minutes: m })} selected={prep === m} onPress={() => setPrep(m)} />
        ))}
      </View>
      {action.isError && <Notice message={t(gone ? "merchant.orders.error.gone" : "merchant.orders.error.action")} />}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label={t("merchant.orders.reject")} variant="secondary" disabled={!left || action.isPending} onPress={() => setRejecting(true)} />
        </View>
        <View style={styles.flex}>
          <Button
            label={t("merchant.orders.accept")}
            disabled={!left}
            loading={action.isPending && !rejecting}
            onPress={() => run({ kind: "accept", body: { prepMinutes: prep } })}
          />
        </View>
      </View>
      <Text tone="muted">{t("merchant.orders.timeoutHint")}</Text>

      <Modal visible={rejecting} transparent animationType="fade" onRequestClose={() => setRejecting(false)}>
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text variant="title">{t("merchant.orders.rejectTitle")}</Text>
            <Text tone="muted">{t("merchant.orders.rejectBody")}</Text>
            {REJECT_REASONS.map((r) => (
              <Button
                key={r}
                label={t(`merchant.orders.rejectReason.${r}`)}
                variant="secondary"
                loading={action.isPending}
                onPress={() => run({ kind: "reject", body: { reasonCode: r } })}
              />
            ))}
            <Button label={t("common.cancel")} variant="secondary" onPress={() => setRejecting(false)} />
          </View>
        </View>
      </Modal>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  backdrop: { flex: 1, justifyContent: "center", padding: spacing.lg, backgroundColor: "rgba(0,0,0,0.4)" },
  dialog: { gap: spacing.sm, padding: spacing.lg, borderRadius: 16, backgroundColor: colors.background },
});

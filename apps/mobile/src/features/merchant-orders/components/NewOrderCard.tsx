import type { RejectOrderRequest } from "@delivery/shared";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, Chip, Notice, ReasonDialog, spacing, StatusPill, Text } from "@/shared/ui";
import { useMerchantOrder } from "../api/merchant-orders";
import { countdown, PREP_OPTIONS } from "../model/timing";
import { useNow, useOrderActions } from "./use-order-actions";

const REJECT_REASONS: readonly RejectOrderRequest["reasonCode"][] = ["TOO_BUSY", "OUT_OF_STOCK", "CLOSING_SOON", "OTHER"];

/** Pedido por aceptar: qué lleva, cuánto paga y cuánto queda para responder. */
export function NewOrderCard({ orderId }: { orderId: string }) {
  const order = useMerchantOrder(orderId);
  const now = useNow(1000);
  const [prep, setPrep] = useState<number>(20);
  const [rejecting, setRejecting] = useState(false);
  const { run, mutation: action, gone } = useOrderActions(orderId, () => setRejecting(false));

  if (order.isPending) return <ActivityIndicator />;
  if (order.isError) return <Notice message={t("merchant.orders.error.load")} />;
  const o = order.data;
  const left = o.merchantResponseDueAt ? countdown(o.merchantResponseDueAt, now) : null;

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

      <ReasonDialog
        visible={rejecting}
        title={t("merchant.orders.rejectTitle")}
        body={t("merchant.orders.rejectBody")}
        reasons={REJECT_REASONS.map((r) => ({ value: r, label: t(`merchant.orders.rejectReason.${r}`) }))}
        loading={action.isPending}
        closeLabel={t("common.cancel")}
        onSelect={(reasonCode) => run({ kind: "reject", body: { reasonCode } })}
        onClose={() => setRejecting(false)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});

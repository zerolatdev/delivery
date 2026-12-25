import type { OrderDto } from "@delivery/shared";
import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useAddresses } from "@/features/addresses";
import { toCheckoutLines, useCartStore } from "@/features/cart";
import { problemCode } from "@/shared/api-client/errors";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";
import { newIdempotencyKey } from "@/shared/lib/idempotency";
import { Button, Card, Chip, colors, Notice, spacing, Text, TextField } from "@/shared/ui";
import { useCheckoutQuote, usePlaceOrder } from "../api/checkout";
import { cashError, parseCash, suggestedBill } from "../model/cash";
import { checkoutErrorMessage, isDefinitiveFailure, issueMessage } from "../model/checkout-messages";

type CashChoice = "exact" | "bill" | "other";

/** «Carrito y pago» del mockup: líneas con sus problemas, dirección, efectivo, totales del servidor y confirmación. */
export function CheckoutView({ onPlaced, onChangeAddress }: { onPlaced: (order: OrderDto) => void; onChangeAddress: () => void }) {
  const cart = useCartStore((s) => s.cart);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const lines = useMemo(() => toCheckoutLines(cart), [cart]);
  const addresses = useAddresses();
  const [addressId, setAddressId] = useState<string | null>(null);
  const [cashChoice, setCashChoice] = useState<CashChoice>("exact");
  const [otherCash, setOtherCash] = useState("");
  const [priceChange, setPriceChange] = useState<{ before: number } | null>(null);
  const keyRef = useRef<string | null>(null);
  const place = usePlaceOrder();

  const address = addresses.data?.find((a) => a.id === addressId) ?? addresses.data?.find((a) => a.isDefault) ?? addresses.data?.[0];
  const store = cart.store;
  const quote = useCheckoutQuote(store && address && lines.length > 0 ? { storeId: store.id, addressId: address.id, lines } : null);

  if (!store || lines.length === 0) return <Text tone="muted">{t("checkout.emptyCart")}</Text>;
  if (addresses.isPending) return <ActivityIndicator style={styles.center} />;

  const pricing = quote.data?.pricing ?? null;
  const issues = quote.data?.issues ?? [];
  const lineIssue = (i: number) => issues.find((issue) => issue.lineIndex === i);
  const generalIssues = issues.filter((issue) => issue.lineIndex === null);
  const total = pricing?.total.cents ?? 0;
  const bill = suggestedBill(total);
  const cashCents = cashChoice === "bill" ? bill : cashChoice === "other" ? parseCash(otherCash) : ({ kind: "none" } as const);
  const cashProblem = pricing ? cashError(cashCents, total) : null;
  const blockedByLines = issues.some((issue) => issue.lineIndex !== null);
  const canPlace = !!address && pricing !== null && issues.length === 0 && cashProblem === null && !quote.isFetching;

  function confirm() {
    if (!pricing || !address || !store) return;
    keyRef.current ??= newIdempotencyKey();
    const body = {
      storeId: store.id,
      addressId: address.id,
      lines,
      paymentMethod: "cash" as const,
      expectedTotal: pricing.total,
      ...(cashCents.kind === "amount" ? { cashChangeFor: { cents: cashCents.cents, currency: "USD" as const } } : {}),
    };
    place.mutate(
      { body, idempotencyKey: keyRef.current },
      {
        onSuccess: (order) => {
          keyRef.current = null;
          onPlaced(order);
        },
        onError: (error) => {
          // Tras un fallo de red se conserva la clave: el próximo toque no puede duplicar el pedido.
          if (isDefinitiveFailure(error)) keyRef.current = null;
          if (problemCode(error) === "PRICE_CHANGED") setPriceChange({ before: pricing.total.cents });
          void quote.refetch();
        },
      },
    );
  }

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="title">{t("checkout.title", { store: store.name })}</Text>

        <Card>
          {cart.lines.map((line, i) => {
            const issue = lineIssue(i);
            return (
              <View key={line.key} style={styles.lineBlock}>
                <View style={styles.row}>
                  <Text variant="label">{`${line.quantity}×`}</Text>
                  <View style={styles.flex}>
                    <Text>{line.name}</Text>
                    {line.options.length > 0 && <Text tone="muted">{line.options.map((o) => o.name).join(", ")}</Text>}
                  </View>
                </View>
                {issue && (
                  <Notice
                    message={t(issueMessage(issue))}
                    action={
                      <Pressable accessibilityRole="button" onPress={() => setQuantity(line.key, 0)} hitSlop={8}>
                        <Text variant="label" style={styles.link}>
                          {t("checkout.remove")}
                        </Text>
                      </Pressable>
                    }
                  />
                )}
              </View>
            );
          })}
        </Card>

        {address ? (
          <Card style={styles.row}>
            <View style={styles.flex}>
              <Text variant="label">{address.label}</Text>
              <Text tone="muted">{address.reference}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => cycleOrChange()}>
              <Text variant="label" style={styles.link}>
                {t("checkout.changeAddress")}
              </Text>
            </Pressable>
          </Card>
        ) : (
          <Button label={t("checkout.noAddress")} variant="secondary" onPress={onChangeAddress} />
        )}

        <Card>
          <Text variant="label">{t("checkout.cashOnly")}</Text>
          <Text tone="muted">{t("checkout.cash.question")}</Text>
          <View style={styles.row}>
            <Chip label={t("checkout.cash.exact")} selected={cashChoice === "exact"} onPress={() => setCashChoice("exact")} />
            {bill.kind === "amount" && (
              <Chip label={formatMoney(bill.cents)} selected={cashChoice === "bill"} onPress={() => setCashChoice("bill")} />
            )}
            <Chip label={t("checkout.cash.other")} selected={cashChoice === "other"} onPress={() => setCashChoice("other")} />
          </View>
          {cashChoice === "other" && (
            <TextField
              label={t("checkout.cash.label")}
              placeholder={t("checkout.cash.placeholder")}
              keyboardType="decimal-pad"
              value={otherCash}
              onChangeText={setOtherCash}
              error={cashProblem && t(cashProblem === "tooLow" ? "checkout.cash.tooLow" : "checkout.cash.invalid")}
            />
          )}
        </Card>

        {quote.isError && <Notice message={t(checkoutErrorMessage(quote.error))} />}
        {generalIssues.map((issue, i) => (
          <Notice key={i} message={t(issueMessage(issue))} />
        ))}
        {pricing ? (
          <Card>
            <Row label={t("checkout.subtotal")} cents={pricing.subtotal.cents} />
            <Row label={t("checkout.deliveryFee")} cents={pricing.deliveryFee.cents} />
            <Row label={t("checkout.total")} cents={pricing.total.cents} strong />
          </Card>
        ) : (
          quote.isFetching && <ActivityIndicator />
        )}
        {place.isError && problemCode(place.error) !== "PRICE_CHANGED" && <Notice message={t(checkoutErrorMessage(place.error))} />}
      </ScrollView>

      <Button
        label={blockedByLines ? t("checkout.removeSoldOut") : t("checkout.confirm", { total: formatMoney(total) })}
        disabled={!canPlace}
        onPress={confirm}
      />

      <Modal visible={priceChange !== null && pricing !== null} transparent animationType="fade" onRequestClose={() => setPriceChange(null)}>
        <View style={styles.backdrop}>
          <View accessibilityRole="alert" style={styles.dialog}>
            <Text variant="title">{t("checkout.priceChanged.title")}</Text>
            <Text tone="muted">{t("checkout.priceChanged.body")}</Text>
            <Text>{t("checkout.priceChanged.compare", { before: formatMoney(priceChange?.before ?? 0), now: formatMoney(total) })}</Text>
            <Button
              label={t("checkout.priceChanged.confirm", { total: formatMoney(total) })}
              disabled={!canPlace}
              onPress={() => (setPriceChange(null), confirm())}
            />
            <Button label={t("checkout.priceChanged.review")} variant="secondary" onPress={() => setPriceChange(null)} />
          </View>
        </View>
      </Modal>

      <Modal visible={place.isPending} transparent animationType="fade">
        <View style={styles.backdrop}>
          <View accessibilityRole="progressbar" style={styles.dialog}>
            <ActivityIndicator />
            <Text variant="title">{t("checkout.sending.title")}</Text>
            <Text tone="muted">{t("checkout.sending.body")}</Text>
          </View>
        </View>
      </Modal>
    </View>
  );

  /** Con varias direcciones «Cambiar» pasa a la siguiente; con una sola, lleva a agregar otra. */
  function cycleOrChange() {
    const list = addresses.data ?? [];
    if (list.length < 2 || !address) return onChangeAddress();
    const next = list[(list.findIndex((a) => a.id === address.id) + 1) % list.length];
    if (next) setAddressId(next.id);
  }
}

function Row({ label, cents, strong = false }: { label: string; cents: number; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text variant={strong ? "label" : undefined} style={styles.flex}>
        {label}
      </Text>
      <Text variant={strong ? "label" : undefined}>{formatMoney(cents)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center" },
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  lineBlock: { gap: spacing.xs },
  link: { color: colors.primary },
  backdrop: { flex: 1, justifyContent: "center", padding: spacing.lg, backgroundColor: "rgba(0,0,0,0.4)" },
  dialog: { gap: spacing.md, padding: spacing.lg, borderRadius: 16, backgroundColor: colors.background },
});

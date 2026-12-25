import { type ActiveDelivery, deliveryFailureReasonSchema } from "@delivery/shared";
import { useEffect, useState } from "react";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";
import { Button, Notice, ReasonDialog } from "@/shared/ui";
import { useRecordFact } from "../api/delivery-actions";
import { DELIVER, FAILURE, PICKUP } from "../model/delivery-step";
import { pickupLabel } from "../model/pickup-payment";

/** Pausa al cambiar de paso: el botón nuevo aparece donde estaba el anterior y un doble toque lo activaría. */
const STEP_PAUSE_MS = 1_000;

function useSettled<T>(value: T): boolean {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), STEP_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled === value;
}

/** Botones del paso actual: «Retiré el pedido» o «Entregué y cobré» / «No pude entregar». */
export function DeliveryActions({ delivery: d, phase }: { delivery: ActiveDelivery; phase: "pickup" | "dropoff" }) {
  const [failing, setFailing] = useState(false);
  const record = useRecordFact(d.id);
  const ready = useSettled(phase);
  return (
    <>
      {record.isError && <Notice message={t("courier.steps.error.save")} />}
      {phase === "pickup" ? (
        <Button label={pickupLabel(d)} loading={record.isPending} onPress={() => record.mutate({ kind: PICKUP })} />
      ) : (
        <>
          <Button
            label={t("courier.steps.delivered", { total: formatMoney(d.cashToCollect.cents) })}
            variant="success"
            disabled={!ready}
            loading={record.isPending}
            onPress={() => record.mutate({ kind: DELIVER, body: { cashCollected: d.cashToCollect } })}
          />
          <Button label={t("courier.steps.failed")} variant="secondary" disabled={!ready || record.isPending} onPress={() => setFailing(true)} />
          <ReasonDialog
            visible={failing}
            title={t("courier.failure.title")}
            body={t("courier.failure.body")}
            reasons={deliveryFailureReasonSchema.options.map((r) => ({ value: r, label: t(`courier.failure.reason.${r}`) }))}
            loading={record.isPending}
            closeLabel={t("courier.failure.keep")}
            onSelect={(reasonCode) => record.mutate({ kind: FAILURE, body: { reasonCode } }, { onSettled: () => setFailing(false) })}
            onClose={() => setFailing(false)}
          />
        </>
      )}
    </>
  );
}

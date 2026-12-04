import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api-client/errors";
import { newIdempotencyKey } from "@/shared/lib/idempotency";
import { type MerchantAction, useMerchantAction } from "../api/merchant-orders";

/**
 * Acciones sobre un pedido con una Idempotency-Key por intento: se reutiliza en reintentos de red
 * (nunca se aplica dos veces) y se descarta tras un éxito o un fallo definitivo.
 */
export function useOrderActions(orderId: string, onDone?: () => void) {
  const mutation = useMerchantAction(orderId);
  const keyRef = useRef<string | null>(null);
  function run(action: MerchantAction) {
    keyRef.current ??= newIdempotencyKey();
    mutation.mutate(
      { action, idempotencyKey: keyRef.current },
      {
        onSuccess: () => {
          keyRef.current = null;
          onDone?.();
        },
        onError: (error) => {
          if (!(error instanceof ApiError && error.transient)) keyRef.current = null;
        },
      },
    );
  }
  /** El pedido cambió por otro lado (cliente, plazo, otro dispositivo). */
  const gone = mutation.error instanceof ApiError && (mutation.error.status === 409 || mutation.error.status === 404);
  return { run, mutation, gone };
}

/** Reloj que se actualiza cada `everyMs` (cuentas regresivas y atrasos). */
export function useNow(everyMs: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

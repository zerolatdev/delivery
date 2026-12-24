import { describe, expect, it } from "vitest";
import type { OutboxEntry } from "@/shared/lib/outbox/outbox-store";
import { deliveryStep, queueIssues, waitingCount } from "./delivery-step";

const entry = (kind: string, over: Partial<OutboxEntry> = {}): OutboxEntry => ({
  id: kind,
  accountId: "a1",
  kind,
  subjectId: "d1",
  payload: null,
  createdAt: 0,
  attempts: 0,
  nextAttemptAt: 0,
  state: "pending",
  lastError: null,
  ...over,
});
const assigned = { id: "d1", status: "ASSIGNED" } as const;
const pickedUp = { id: "d1", status: "PICKED_UP" } as const;

describe("deliveryStep", () => {
  it("sin nada en cola manda el estado del servidor", () => {
    expect(deliveryStep(assigned, [])).toEqual({ phase: "pickup", unsent: false, blocked: false });
    expect(deliveryStep(pickedUp, [])).toEqual({ phase: "dropoff", unsent: false, blocked: false });
  });

  it("sin señal el flujo avanza con lo que el repartidor ya hizo", () => {
    expect(deliveryStep(assigned, [entry("courier.pickup")])).toEqual({ phase: "dropoff", unsent: true, blocked: false });
    expect(deliveryStep(assigned, [entry("courier.pickup"), entry("courier.deliver")]).phase).toBe("closed");
    expect(deliveryStep(pickedUp, [entry("courier.failure")]).phase).toBe("closed");
  });

  it("ignora la cola de otras entregas", () => {
    expect(deliveryStep(assigned, [entry("courier.pickup", { subjectId: "d0" })]).phase).toBe("pickup");
  });

  it("un rechazo detiene el flujo donde va el servidor hasta que se resuelva", () => {
    const entries = [entry("courier.pickup", { state: "needs_attention" }), entry("courier.deliver")];
    expect(deliveryStep(assigned, entries)).toEqual({ phase: "pickup", unsent: true, blocked: true });
  });
});

describe("avisos de la cola", () => {
  it("cuenta lo que ya falló al menos una vez: un envío normal no parpadea", () => {
    expect(waitingCount([entry("courier.pickup")])).toBe(0);
    // La segunda está frenada por la primera aunque no se haya intentado.
    expect(waitingCount([entry("courier.pickup", { attempts: 1 }), entry("courier.deliver")])).toBe(2);
    expect(waitingCount([entry("courier.pickup", { state: "needs_attention", attempts: 1 })])).toBe(0);
  });

  it("explica cada rechazo", () => {
    const issue = (kind: string, lastError: string | null) => queueIssues([entry(kind, { state: "needs_attention", lastError })])[0]?.message;
    expect(issue("courier.pickup", "ORDER_TRANSITION_NOT_ALLOWED")).toBe("courier.queue.issue.notReady");
    expect(issue("courier.deliver", "ORDER_TRANSITION_NOT_ALLOWED")).toBe("courier.queue.issue.closed");
    expect(issue("courier.deliver", "DELIVERY_NOT_FOUND")).toBe("courier.queue.issue.closed");
    expect(issue("courier.deliver", "CASH_AMOUNT_MISMATCH")).toBe("courier.queue.issue.cash");
    expect(issue("courier.failure", null)).toBe("courier.queue.issue.unexpected");
    expect(queueIssues([entry("courier.pickup")])).toEqual([]);
  });
});

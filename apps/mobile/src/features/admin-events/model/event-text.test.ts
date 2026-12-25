import { expect, it } from "vitest";
import { eventSubject, eventsSummary, eventTitle } from "./event-text";

it("explica el evento en español y muestra tal cual uno desconocido", () => {
  expect(eventTitle("orders.delivered")).toBe("Pedido entregado");
  expect(eventTitle("nuevo.tipo")).toBe("nuevo.tipo");
});

it("muestra el id completo para poder buscarlo", () => {
  expect(eventSubject({ aggregateType: "order", aggregateId: "0195-abcd" })).toBe("Pedido 0195-abcd");
  expect(eventSubject({ aggregateType: "account", aggregateId: "0195-ffff" })).toBe("account 0195-ffff");
});

it("resume cuántos esperan una acción y cuántos se reintentan solos", () => {
  expect(eventsSummary({ failedCount: 2, retryingCount: 1 })).toBe("Fallidos: 2 · Reintentando: 1");
  expect(eventsSummary({ failedCount: 0, retryingCount: 0 })).toBe("Todo en orden. No hay eventos con error.");
});

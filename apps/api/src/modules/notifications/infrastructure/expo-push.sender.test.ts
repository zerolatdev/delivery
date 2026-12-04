import { describe, expect, it } from "vitest";
import { ExpoPushSender } from "./expo-push.sender.js";

const message = (n: number) => ({ to: `ExpoPushToken[${n}]`, title: "Pedido aceptado", body: "b", data: { orderId: "o" } });
const respond = (status: number, body: unknown) => async () => Response.json(body, { status });

describe("ExpoPushSender", () => {
  it("traduce los tickets de Expo: ok, DeviceNotRegistered y MessageRateExceeded", async () => {
    const sender = new ExpoPushSender(undefined, respond(200, {
      data: [
        { status: "ok", id: "ticket-1" },
        { status: "error", message: "not registered", details: { error: "DeviceNotRegistered" } },
        { status: "error", message: "rate", details: { error: "MessageRateExceeded" } },
        { status: "error", message: "too big", details: { error: "MessageTooBig" } },
      ],
    }));
    expect(await sender.send([1, 2, 3, 4].map(message))).toEqual([
      { status: "accepted", ticketId: "ticket-1" },
      { status: "invalid_token" },
      { status: "failed", retryable: true, reason: "MessageRateExceeded" },
      { status: "failed", retryable: false, reason: "MessageTooBig" },
    ]);
  });

  it("5xx, 429 y errores de red son reintentables; otros 4xx no", async () => {
    for (const [status, retryable] of [[500, true], [429, true], [400, false]] as const) {
      const [outcome] = await new ExpoPushSender(undefined, respond(status, {})).send([message(1)]);
      expect(outcome).toEqual({ status: "failed", retryable, reason: `http ${status}` });
    }
    const offline = new ExpoPushSender(undefined, async () => {
      throw new TypeError("fetch failed");
    });
    expect(await offline.send([message(1)])).toEqual([{ status: "failed", retryable: true, reason: "network: TypeError" }]);
  });

  it("una respuesta con otra cantidad de tickets no se interpreta", async () => {
    const sender = new ExpoPushSender(undefined, respond(200, { data: [] }));
    expect(await sender.send([message(1)])).toEqual([{ status: "failed", retryable: false, reason: "unexpected response" }]);
  });

  it("parte en lotes de 100 y manda el token de acceso si existe", async () => {
    const requests: { size: number; auth: string | null }[] = [];
    const sender = new ExpoPushSender("expo-secret", async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as unknown[];
      requests.push({ size: body.length, auth: new Headers(init?.headers).get("authorization") });
      return Response.json({ data: body.map((_, i) => ({ status: "ok", id: String(i) })) });
    });
    const outcomes = await sender.send(Array.from({ length: 150 }, (_, i) => message(i)));
    expect(outcomes).toHaveLength(150);
    expect(requests).toEqual([
      { size: 100, auth: "Bearer expo-secret" },
      { size: 50, auth: "Bearer expo-secret" },
    ]);
  });
});

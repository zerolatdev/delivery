import { describe, expect, it } from "vitest";
import { FakePushSender } from "../../../../test/fakes/fake-push-sender.js";
import type { PushSender } from "../domain/ports/push-sender.js";
import { ConsolePushSender } from "./console-push.sender.js";

// Suite de contrato (LSP): toda implementación del puerto la pasa.
describe.each<[string, PushSender]>([
  ["ConsolePushSender", new ConsolePushSender()],
  ["FakePushSender", new FakePushSender()],
])("contrato de PushSender: %s", (_, sender) => {
  it("devuelve un resultado por mensaje, en el mismo orden", async () => {
    const messages = [1, 2, 3].map((n) => ({ to: `ExpoPushToken[${n}]`, title: "t", body: "b" }));
    const outcomes = await sender.send(messages);
    expect(outcomes).toHaveLength(3);
    expect(outcomes.every((o) => o.status === "accepted")).toBe(true);
  });

  it("sin mensajes no envía nada", async () => {
    expect(await sender.send([])).toEqual([]);
  });
});

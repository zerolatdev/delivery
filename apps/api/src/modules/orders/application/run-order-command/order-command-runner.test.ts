import { v7 as uuidv7 } from "uuid";
import { describe, expect, it } from "vitest";
import { orderFixture } from "../../../../../test/contracts/order-repository.contract.js";
import { InMemoryOrderRepository } from "../../../../../test/fakes/in-memory-order.repository.js";
import { domainError, err, type Result } from "../../../../shared-kernel/index.js";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import type { OrderRepository } from "../../domain/ports/order.repository.js";
import { OrderCommandRunner } from "./order-command-runner.js";

const uow: UnitOfWork = { run: (work) => work() };
const now = () => new Date("2026-12-04T17:01:00.000Z");
const merchant = { type: "merchant", id: uuidv7() } as const;
const accept = { type: "merchant.accept", prepMinutes: 20 } as const;
const anyone = () => true;

async function setup(repo: OrderRepository = new InMemoryOrderRepository()) {
  const order = orderFixture();
  await repo.create(order, { key: uuidv7(), requestHash: "h" });
  return { repo, id: order.state.id, runner: new OrderCommandRunner(uow, repo, now) };
}
const code = <T>(r: Result<T, { code: string }>) => (r.ok ? "ok" : r.error.code);

describe("OrderCommandRunner", () => {
  it("aplica la transición y la guarda", async () => {
    const { repo, id, runner } = await setup();
    expect(code(await runner.run(id, merchant, accept, "k1", anyone))).toBe("ok");
    expect((await repo.findById(id))?.state.status).toBe("ACCEPTED");
  });

  it("un reintento con la misma clave devuelve el estado actual sin error", async () => {
    const { repo, id, runner } = await setup();
    await runner.run(id, merchant, accept, "k1", anyone);
    const retry = await runner.run(id, merchant, accept, "k1", anyone);
    expect([code(retry), retry.ok && retry.value.state.seq]).toEqual(["ok", 2]);
    expect(await repo.timeline(id)).toHaveLength(2);
  });

  it("sin clave, repetir la acción choca con la tabla", async () => {
    const { id, runner } = await setup();
    await runner.run(id, merchant, accept, null, anyone);
    expect(code(await runner.run(id, merchant, accept, null, anyone))).toBe("ORDER_TRANSITION_NOT_ALLOWED");
  });

  it.each([
    ["ajeno", (id: string) => id, () => false],
    ["inexistente", () => uuidv7(), anyone],
    ["con id mal formado", () => "x", anyone],
  ])("pedido %s → NOT_FOUND", async (_name, pick, canAct) => {
    const { id, runner } = await setup();
    expect(code(await runner.run(pick(id), merchant, accept, null, canAct))).toBe("NOT_FOUND");
  });

  it("relee y reintenta una vez si otro proceso escribió en medio", async () => {
    const inner = new InMemoryOrderRepository();
    let conflicts = 1;
    const flaky: OrderRepository = Object.assign(Object.create(inner), {
      save: async (...args: Parameters<OrderRepository["save"]>) =>
        conflicts-- > 0 ? err(domainError("conflict", "CONCURRENT_MODIFICATION", "x")) : inner.save(...args),
    });
    const { id, runner } = await setup(flaky);
    expect(code(await runner.run(id, merchant, accept, null, anyone))).toBe("ok");

    conflicts = 2;
    const second = await setup(flaky);
    expect(code(await second.runner.run(second.id, merchant, accept, null, anyone))).toBe("CONCURRENT_MODIFICATION");
  });
});

import { v7 as uuidv7 } from "uuid";
import { describe, expect, it, vi } from "vitest";
import { orderFixture } from "../../../../../test/contracts/order-repository.contract.js";
import { InMemoryOrderRepository } from "../../../../../test/fakes/in-memory-order.repository.js";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import { OrderDeadlinesPoller } from "../../infrastructure/jobs/order-deadlines.poller.js";
import { OrderCommandRunner } from "../run-order-command/order-command-runner.js";
import { ExpireUnansweredOrders } from "./expire-unanswered-orders.handler.js";

const uow: UnitOfWork = { run: (work) => work() };
const placedAt = new Date("2026-12-04T17:00:00.000Z"); // fecha del fixture; plazo = +5 min
const at = (min: number) => new Date(placedAt.getTime() + min * 60_000);

async function setup(clock: Date) {
  const repo = new InMemoryOrderRepository();
  const runner = new OrderCommandRunner(uow, repo, () => clock);
  const [pending, accepted] = [orderFixture(), orderFixture()];
  for (const o of [pending, accepted]) await repo.create(o, { key: uuidv7(), requestHash: "h" });
  // El comercio aceptó a tiempo (minuto 1), antes de que corra la revisión.
  const early = new OrderCommandRunner(uow, repo, () => at(1));
  await early.run(accepted.state.id, { type: "merchant", id: uuidv7() }, { type: "merchant.accept", prepMinutes: 20 }, null, () => true);
  return { repo, pending: pending.state.id, accepted: accepted.state.id, expire: new ExpireUnansweredOrders(repo, runner, () => clock) };
}

describe("ExpireUnansweredOrders", () => {
  it("cancela con MERCHANT_TIMEOUT solo los PLACED vencidos y publica orders.cancelled", async () => {
    const { repo, pending, accepted, expire } = await setup(at(5));
    expect(await expire.runOnce()).toBe(1);
    expect((await repo.findById(pending))?.state.status).toBe("CANCELLED");
    expect((await repo.findById(accepted))?.state.status).toBe("ACCEPTED");
    expect((await repo.timeline(pending)).at(-1)).toMatchObject({ type: "system.merchant_timeout", reasonCode: "MERCHANT_TIMEOUT", actor: { type: "system", id: null } });
    expect(repo.published.filter((e) => e.aggregateId === pending).map((e) => e.type)).toEqual(["orders.placed", "orders.cancelled"]);
    expect(await expire.runOnce()).toBe(0);
  });

  it("no toca nada antes del plazo", async () => {
    const { repo, pending, expire } = await setup(at(4));
    expect(await expire.runOnce()).toBe(0);
    expect((await repo.findById(pending))?.state.status).toBe("PLACED");
  });
});

describe("OrderDeadlinesPoller", () => {
  it("no solapa pasadas y registra el error sin romper el intervalo", async () => {
    let release: () => void = () => {};
    const runOnce = vi.fn(() => new Promise<number>((resolve) => (release = () => resolve(0))));
    const logger = { error: vi.fn() };
    const poller = new OrderDeadlinesPoller({ runOnce } as unknown as ExpireUnansweredOrders, logger, 30_000, false);
    const first = poller.tick();
    await poller.tick(); // la anterior sigue corriendo: se salta
    release();
    await first;
    expect(runOnce).toHaveBeenCalledTimes(1);

    runOnce.mockRejectedValueOnce(new Error("bd caída"));
    await poller.tick();
    expect(logger.error).toHaveBeenCalledWith({ err: "bd caída" }, "orders: falló la revisión de plazos");
  });
});

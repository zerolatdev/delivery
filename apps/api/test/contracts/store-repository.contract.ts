import { v7 as uuidv7 } from "uuid";
import { beforeAll, describe, expect, it } from "vitest";
import type { StoreRepository } from "../../src/modules/catalog/domain/ports/store.repository.js";
import { createStore, pauseStore, publishStore, type Store, type StoreId } from "../../src/modules/catalog/domain/store.js";
import { WeeklySchedule } from "../../src/modules/catalog/domain/weekly-schedule.js";
import { type AccountId, GeoPoint, Money } from "../../src/shared-kernel/index.js";

function unwrap<T>(r: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const lunch = unwrap(WeeklySchedule.create([{ weekday: 1, opensAt: "11:00", closesAt: "15:00" }]));

/** Comercio en borrador de una cuenta nueva. */
export function storeFixture(name = "Asadero El Zumbeño", owner = uuidv7() as AccountId): Store {
  return unwrap(
    createStore({
      id: uuidv7() as StoreId,
      ownerAccountId: owner,
      vertical: "restaurant",
      profile: {
        name,
        description: "Pollo a la brasa",
        location: unwrap(GeoPoint.create(-4.8686, -79.1325)),
        prepTimeMinutes: 25,
        minimumOrder: unwrap(Money.fromCents(300)),
      },
      schedule: lunch,
    }),
  );
}

// Suite de contrato (regla L de CLAUDE.md): el fake y el adaptador real deben pasarla igual.
export function storeRepositoryContract(name: string, setup: () => Promise<StoreRepository>): void {
  describe(`${name} cumple el contrato de StoreRepository`, () => {
    let repo: StoreRepository;
    beforeAll(async () => {
      repo = await setup();
    });

    it("guarda y lee un comercio completo por id y por dueño", async () => {
      const store = unwrap(pauseStore(storeFixture(), new Date("2026-12-07T17:00:00.000Z"), 30));
      expect(await repo.save(store)).toBe(true);
      expect(await repo.findById(store.id)).toEqual(store);
      expect(await repo.findByOwner(store.ownerAccountId)).toEqual(store);
    });

    it("devuelve null si no existe", async () => {
      expect(await repo.findById(uuidv7() as StoreId)).toBeNull();
      expect(await repo.findByOwner(uuidv7() as AccountId)).toBeNull();
    });

    it("actualiza sin cambiar dueño ni rubro", async () => {
      const store = storeFixture();
      await repo.save(store);
      const changed = { ...store, name: "Nuevo nombre", minimumOrder: null, ownerAccountId: uuidv7() as AccountId };
      expect(await repo.save(changed)).toBe(true);
      expect(await repo.findById(store.id)).toEqual({ ...changed, ownerAccountId: store.ownerAccountId });
    });

    it("no crea un segundo comercio para la misma cuenta", async () => {
      const first = storeFixture();
      await repo.save(first);
      const second = storeFixture("Otro", first.ownerAccountId);
      expect(await repo.save(second)).toBe(false);
      expect(await repo.findById(second.id)).toBeNull();
    });

    it("lista solo los publicados, por nombre", async () => {
      const b = unwrap(publishStore(storeFixture("zz Pizzería B")));
      const a = unwrap(publishStore(storeFixture("zz Asadero A")));
      await repo.save(b);
      await repo.save(a);
      await repo.save(storeFixture("zz Borrador"));
      const names = (await repo.listActive()).map((s) => s.name).filter((n) => n.startsWith("zz"));
      expect(names).toEqual(["zz Asadero A", "zz Pizzería B"]);
    });
  });
}

import { v7 as uuidv7 } from "uuid";
import { beforeAll, describe, expect, it } from "vitest";
import type { Address, AddressId } from "../../src/modules/customers/domain/address.js";
import type { AddressRepository } from "../../src/modules/customers/domain/ports/address.repository.js";
import { type AccountId, GeoPoint } from "../../src/shared-kernel/index.js";

const location = (() => {
  const r = GeoPoint.create(-4.8686, -79.1325);
  if (!r.ok) throw new Error("punto inválido");
  return r.value;
})();

let clock = Date.UTC(2026, 11, 1);
function address(accountId: AccountId, isDefault = false): Address {
  clock += 60_000;
  return {
    id: uuidv7() as AddressId,
    accountId,
    label: "Casa",
    location,
    reference: "Frente al parque",
    street: null,
    neighborhood: "Centro",
    isDefault,
    createdAt: new Date(clock),
    deletedAt: null,
  };
}
const account = () => uuidv7() as AccountId;
const key = (k = uuidv7()) => ({ key: k, fingerprint: `huella-${k}` });

export interface AddressRepositoryHarness {
  readonly repo: AddressRepository;
  /** Corre `work` dentro de una transacción (el fake no las necesita). */
  inTx<T>(work: () => Promise<T>): Promise<T>;
}

// Suite de contrato (regla L de CLAUDE.md): el fake y el adaptador real deben pasarla igual.
export function addressRepositoryContract(name: string, setup: () => Promise<AddressRepositoryHarness>): void {
  describe(`${name} cumple el contrato de AddressRepository`, () => {
    let repo: AddressRepository;
    let inTx: AddressRepositoryHarness["inTx"];
    beforeAll(async () => {
      ({ repo, inTx } = await setup());
    });

    it("listLiveForUpdate, dentro de una transacción, devuelve lo mismo que listLive", async () => {
      const me = account();
      await repo.insert(address(me, true), key());
      expect(await inTx(() => repo.listLiveForUpdate(me))).toEqual(await repo.listLive(me));
      expect(await inTx(() => repo.listLiveForUpdate(account()))).toEqual([]);
    });

    it("guarda y lee la dirección igual, con el pin intacto, en orden de creación", async () => {
      const me = account();
      const first = address(me, true);
      const second = address(me);
      await repo.insert(second, key());
      await repo.insert(first, key());
      expect(await repo.listLive(me)).toEqual([first, second]);
      expect(await repo.findLive(me, first.id)).toEqual(first);
    });

    it("no devuelve direcciones de otra cuenta ni borradas", async () => {
      const me = account();
      const mine = address(me, true);
      await repo.insert(mine, key());
      expect(await repo.findLive(account(), mine.id)).toBeNull();
      await repo.save([{ ...mine, isDefault: false, deletedAt: new Date(clock) }]);
      expect(await repo.findLive(me, mine.id)).toBeNull();
      expect(await repo.listLive(me)).toEqual([]);
    });

    it("encuentra por Idempotency-Key solo en la misma cuenta, aunque esté borrada", async () => {
      const me = account();
      const k = key();
      const created = address(me, true);
      await repo.insert(created, k);
      const deleted = { ...created, isDefault: false, deletedAt: new Date(clock) };
      await repo.save([deleted]);
      expect(await repo.findByIdempotencyKey(me, k.key)).toEqual({ address: deleted, fingerprint: k.fingerprint });
      expect(await repo.findByIdempotencyKey(account(), k.key)).toBeNull();
    });

    it("rechaza repetir la Idempotency-Key en la misma cuenta, pero no en otra", async () => {
      const me = account();
      const k = key();
      await repo.insert(address(me), k);
      await expect(repo.insert(address(me), k)).rejects.toThrow();
      await expect(repo.insert(address(account()), k)).resolves.toBeUndefined();
    });

    it("cambia la predeterminada sin importar el orden de los cambios", async () => {
      const me = account();
      const old = address(me, true);
      const next = address(me);
      await repo.insert(old, key());
      await repo.insert(next, key());
      await repo.save([{ ...next, isDefault: true }, { ...old, isDefault: false }]);
      expect((await repo.listLive(me)).map((a) => [a.id, a.isDefault])).toEqual([
        [old.id, false],
        [next.id, true],
      ]);
    });

    it("impide dos predeterminadas vivas en la misma cuenta", async () => {
      const me = account();
      const a = address(me, true);
      const b = address(me);
      await repo.insert(a, key());
      await expect(repo.insert({ ...b, isDefault: true }, key())).rejects.toThrow();
      await repo.insert(b, key());
      await expect(repo.save([{ ...b, isDefault: true }])).rejects.toThrow();
    });
  });
}

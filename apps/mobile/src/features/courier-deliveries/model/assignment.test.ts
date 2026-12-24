import type { ActiveDelivery } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import { nextAssignment } from "./assignment";

const delivery = { id: "d1" } as ActiveDelivery;
const other = { id: "d2" } as ActiveDelivery;

describe("nextAssignment", () => {
  it("primera carga sin entrega: no hay nada que avisar", () => {
    expect(nextAssignment(undefined, null)).toEqual({ delivery: null, lost: false });
  });

  it("si la entrega desaparece sin que el repartidor la cierre, lo avisa hasta que se descarte", () => {
    const lost = nextAssignment({ delivery, lost: false }, null);
    expect(lost).toEqual({ delivery: null, lost: true });
    expect(nextAssignment(lost, null).lost).toBe(true);
  });

  it("si el repartidor la estaba cerrando, que desaparezca es lo esperado", () => {
    const closing = nextAssignment({ delivery, lost: false, closing: true }, delivery);
    expect(closing).toEqual({ delivery, lost: false, closing: true });
    expect(nextAssignment(closing, null)).toEqual({ delivery: null, lost: false });
  });

  it("una entrega nueva borra el aviso", () => {
    expect(nextAssignment({ delivery: null, lost: true }, other)).toEqual({ delivery: other, lost: false });
    expect(nextAssignment({ delivery, lost: false, closing: true }, other)).toEqual({ delivery: other, lost: false });
  });
});

import { describe, expect, it } from "vitest";
import { payAtPickup, pickupLabel } from "./pickup-payment";

describe("pago al local al recoger", () => {
  it("dice cuánto se paga y lo confirma en el botón", () => {
    const delivery = { merchantPayout: { cents: 1080, currency: "USD" as const } };
    expect(payAtPickup(delivery)).toBe("$10,80");
    expect(pickupLabel(delivery)).toBe("Pagué $10,80 y recogí el pedido");
  });

  it.each([
    ["el API aún no lo sabe", { merchantPayout: null }],
    ["entrega guardada antes de existir el dato", {}],
  ])("sin monto deja el botón de siempre: %s", (_name, delivery) => {
    expect(payAtPickup(delivery)).toBeNull();
    expect(pickupLabel(delivery)).toBe("Retiré el pedido");
  });
});

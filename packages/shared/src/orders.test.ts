import { describe, expect, it } from "vitest";
import {
  acceptOrderRequestSchema,
  adminCancelOrderRequestSchema,
  cancelOrderRequestSchema,
  checkoutQuoteRequestSchema,
  orderListQuerySchema,
  orderReasonCodeSchema,
  placeOrderRequestSchema,
} from "./orders";

const id = (n: number) => `0190f000-0000-7000-8000-00000000000${n}`;
const usd = (cents: number) => ({ cents, currency: "USD" as const });

const quote = {
  storeId: id(1),
  addressId: id(2),
  lines: [{ productId: id(3), quantity: 2, optionIds: [id(4)] }],
};

describe("checkoutQuoteRequestSchema", () => {
  it("acepta un carrito válido", () => expect(checkoutQuoteRequestSchema.parse(quote)).toEqual(quote));
  it("rechaza un carrito vacío", () => {
    expect(checkoutQuoteRequestSchema.safeParse({ ...quote, lines: [] }).success).toBe(false);
  });
  it.each([0, 51, 1.5])("rechaza la cantidad %d", (quantity) => {
    const lines = [{ ...quote.lines[0], quantity }];
    expect(checkoutQuoteRequestSchema.safeParse({ ...quote, lines }).success).toBe(false);
  });
});

describe("placeOrderRequestSchema", () => {
  const order = { ...quote, paymentMethod: "cash", expectedTotal: usd(1250) };

  it("acepta efectivo sin «paga con»", () => expect(placeOrderRequestSchema.safeParse(order).success).toBe(true));
  it("acepta «paga con» igual o mayor al total", () => {
    expect(placeOrderRequestSchema.safeParse({ ...order, cashChangeFor: usd(2000) }).success).toBe(true);
    expect(placeOrderRequestSchema.safeParse({ ...order, cashChangeFor: usd(1250) }).success).toBe(true);
  });
  it("rechaza «paga con» menor al total", () => {
    const result = placeOrderRequestSchema.safeParse({ ...order, cashChangeFor: usd(1000) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["cashChangeFor"]);
  });
  it("rechaza métodos de pago distintos de efectivo", () => {
    expect(placeOrderRequestSchema.safeParse({ ...order, paymentMethod: "card" }).success).toBe(false);
  });
});

describe("comandos", () => {
  it.each([4, 121])("rechaza %d minutos de preparación", (prepMinutes) => {
    expect(acceptOrderRequestSchema.safeParse({ prepMinutes }).success).toBe(false);
  });
  it("el cliente no puede usar un motivo del comercio", () => {
    expect(cancelOrderRequestSchema.safeParse({ reasonCode: "OUT_OF_STOCK" }).success).toBe(false);
  });
  it("la cancelación del admin exige nota", () => {
    expect(adminCancelOrderRequestSchema.safeParse({ reasonCode: "OTHER" }).success).toBe(false);
    expect(adminCancelOrderRequestSchema.safeParse({ reasonCode: "OTHER", note: "Pedido duplicado" }).success).toBe(true);
  });
  it("la línea de tiempo acepta el plazo vencido del sistema", () => {
    expect(orderReasonCodeSchema.parse("MERCHANT_TIMEOUT")).toBe("MERCHANT_TIMEOUT");
  });
});

describe("orderListQuerySchema", () => {
  it("usa 20 por defecto y convierte el límite de la query", () => {
    expect(orderListQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(orderListQuerySchema.parse({ limit: "5", status: "PLACED" })).toEqual({ limit: 5, status: "PLACED" });
  });
});

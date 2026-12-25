import { expect, it } from "vitest";
import { ApiError } from "@/shared/api-client/errors";
import { deliveryErrorMessage } from "./delivery-error";

const http = (status: number, code?: string) => new ApiError("http", status, "x", code ? { code } : undefined);

it("traduce los rechazos del despacho a un mensaje accionable", () => {
  expect(deliveryErrorMessage(http(409, "ALREADY_ASSIGNED"))).toBe("courier.delivery.error.taken");
  // Ya no existe o la canceló el comercio: para el repartidor es lo mismo.
  expect(deliveryErrorMessage(http(404, "DELIVERY_NOT_FOUND"))).toBe("courier.delivery.error.gone");
  expect(deliveryErrorMessage(http(409, "DELIVERY_TRANSITION_NOT_ALLOWED"))).toBe("courier.delivery.error.gone");
  expect(deliveryErrorMessage(http(409, "COURIER_OFFLINE"))).toBe("courier.delivery.error.offline");
  expect(deliveryErrorMessage(http(409, "HAS_ACTIVE_DELIVERY"))).toBe("courier.delivery.error.hasActive");
  expect(deliveryErrorMessage(http(409, "CASH_LIMIT_REACHED"))).toBe("courier.delivery.error.cashLimit");
  expect(deliveryErrorMessage(new ApiError("network", null, "x"))).toBe("courier.delivery.error.network");
  expect(deliveryErrorMessage(http(500))).toBe("courier.delivery.error.unexpected");
});

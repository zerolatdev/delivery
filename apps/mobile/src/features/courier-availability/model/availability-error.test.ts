import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api-client/errors";
import { availabilityErrorMessage } from "./availability-error";

describe("availabilityErrorMessage", () => {
  it("con una entrega en curso explica por qué no puede salir de turno", () => {
    const error = new ApiError("http", 409, "x", { code: "HAS_ACTIVE_DELIVERY" });
    expect(availabilityErrorMessage(error)).toBe("courier.shift.error.activeDelivery");
  });

  it("sin señal pide revisar la conexión; lo demás es genérico", () => {
    expect(availabilityErrorMessage(new ApiError("network", null, "x"))).toBe("courier.shift.error.network");
    expect(availabilityErrorMessage(new ApiError("timeout", null, "x"))).toBe("courier.shift.error.network");
    expect(availabilityErrorMessage(new ApiError("http", 500, "x"))).toBe("courier.shift.error.unexpected");
  });
});

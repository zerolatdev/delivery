import { describe, expect, it } from "vitest";
import { parseAuthCallback } from "./auth-callback";

describe("parseAuthCallback", () => {
  it("código PKCE (recuperar contraseña)", () => {
    expect(parseAuthCallback("appdelivery://auth-callback?code=abc")).toEqual({ kind: "code", code: "abc" });
  });
  it("token_hash de la confirmación del registro, también en Expo Go", () => {
    expect(parseAuthCallback("exp://192.168.1.5:8081/--/auth-callback?token_hash=th&type=email")).toEqual({
      kind: "token_hash",
      tokenHash: "th",
      type: "email",
    });
  });
  it("enlace vencido → error con su código", () => {
    expect(
      parseAuthCallback("appdelivery://auth-callback#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid"),
    ).toEqual({ kind: "error", code: "otp_expired" });
  });
  it("tokens de sesión en el fragmento (flujo implícito) se ignoran", () => {
    expect(parseAuthCallback("appdelivery://auth-callback#access_token=at&refresh_token=rt&type=signup")).toEqual({ kind: "none" });
  });
  it("tipo desconocido o sin parámetros → none", () => {
    expect(parseAuthCallback("appdelivery://auth-callback?token_hash=th&type=magiclink")).toEqual({ kind: "none" });
    expect(parseAuthCallback("appdelivery://auth-callback")).toEqual({ kind: "none" });
  });
});

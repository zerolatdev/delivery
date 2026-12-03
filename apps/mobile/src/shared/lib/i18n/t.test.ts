import { describe, expect, it } from "vitest";
import { es } from "./es";
import { interpolate, t } from "./t";

describe("t", () => {
  it("devuelve el texto en español de la clave", () => {
    expect(t("connection.offline")).toBe(es["connection.offline"]);
  });

  it("reemplaza los parámetros {nombre}", () => {
    expect(interpolate("Hola, {name}. Tienes {count} pedidos.", { name: "Ana", count: 2 })).toBe(
      "Hola, Ana. Tienes 2 pedidos.",
    );
  });

  it("deja visible un parámetro que falta, para notarlo en desarrollo", () => {
    expect(interpolate("Hola, {name}", {})).toBe("Hola, {name}");
  });

  it("ningún texto queda vacío", () => {
    for (const [key, text] of Object.entries(es)) expect(text.trim(), key).not.toBe("");
  });
});

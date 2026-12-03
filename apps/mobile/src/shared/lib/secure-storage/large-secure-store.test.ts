import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { LargeSecureStore } from "./large-secure-store";

function setup() {
  const secure = new Map<string, string>();
  const plain = new Map<string, string>();
  const store = new LargeSecureStore(
    {
      getItemAsync: async (k) => secure.get(k) ?? null,
      setItemAsync: async (k, v) => void secure.set(k, v),
      deleteItemAsync: async (k) => void secure.delete(k),
    },
    {
      getItem: async (k) => plain.get(k) ?? null,
      setItem: async (k, v) => void plain.set(k, v),
      removeItem: async (k) => void plain.delete(k),
    },
    (n) => new Uint8Array(randomBytes(n)),
  );
  return { store, secure, plain };
}

// Sesión de Supabase de tamaño real: pasa los 2048 bytes que admite SecureStore.
const session = JSON.stringify({ access_token: "a".repeat(1500), refresh_token: "r".repeat(600), user: { email: "ana@example.com" } });

describe("LargeSecureStore", () => {
  it("guarda y recupera un valor de más de 2048 bytes", async () => {
    const { store } = setup();
    await store.setItem("sb-abc-auth-token", session);
    expect(await store.getItem("sb-abc-auth-token")).toBe(session);
  });

  it("el almacén plano solo ve texto cifrado y SecureStore solo la clave", async () => {
    const { store, secure, plain } = setup();
    await store.setItem("sb-abc-auth-token", session);
    const [stored] = [...plain.values()];
    expect(stored).not.toContain("ana@example.com");
    expect([...secure.keys()]).toEqual(["enc.sb-abc-auth-token"]);
    expect([...secure.values()][0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it("cada escritura usa una clave nueva", async () => {
    const { store, secure } = setup();
    await store.setItem("k", "v1");
    const first = secure.get("enc.k");
    await store.setItem("k", "v2");
    expect(secure.get("enc.k")).not.toBe(first);
    expect(await store.getItem("k")).toBe("v2");
  });

  it("removeItem borra ambos; un ítem inexistente o sin clave devuelve null", async () => {
    const { store, secure } = setup();
    await store.setItem("k", "v");
    await store.removeItem("k");
    expect(await store.getItem("k")).toBeNull();
    await store.setItem("k2", "v");
    secure.clear();
    expect(await store.getItem("k2")).toBeNull();
  });
});

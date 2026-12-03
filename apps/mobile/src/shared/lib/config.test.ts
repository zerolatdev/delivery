import { describe, expect, it } from "vitest";
import { resolveApiUrl, resolveSupabaseConfig } from "./config";

describe("resolveApiUrl", () => {
  it("usa EXPO_PUBLIC_API_URL si está definida, sin barra final", () => {
    expect(resolveApiUrl({ apiUrl: "https://api.example.com/", devHostUri: "192.168.1.5:8081" })).toBe(
      "https://api.example.com",
    );
  });

  it("en desarrollo, sin variable, apunta al puerto 3000 del host de Metro", () => {
    expect(resolveApiUrl({ apiUrl: undefined, devHostUri: "192.168.1.5:8081" })).toBe("http://192.168.1.5:3000");
  });

  it.each(["", "   "])("en desarrollo, con la variable vacía (%j, como en .env.example), usa el host de Metro", (apiUrl) => {
    expect(resolveApiUrl({ apiUrl, devHostUri: "192.168.1.5:8081" })).toBe("http://192.168.1.5:3000");
  });

  it("falla si no hay variable ni host de Metro", () => {
    expect(() => resolveApiUrl({ apiUrl: undefined, devHostUri: undefined })).toThrow(/EXPO_PUBLIC_API_URL/);
  });

  it("falla si la variable no es una URL", () => {
    expect(() => resolveApiUrl({ apiUrl: "no-es-url", devHostUri: undefined })).toThrow(/EXPO_PUBLIC_API_URL/);
  });
});

describe("resolveSupabaseConfig", () => {
  it("acepta https y quita la barra final", () => {
    expect(resolveSupabaseConfig({ url: "https://abc.supabase.co/", publishableKey: "sb_publishable_x" })).toEqual({
      url: "https://abc.supabase.co",
      publishableKey: "sb_publishable_x",
    });
  });
  it.each([
    [{ url: "http://abc.supabase.co", publishableKey: "k" }],
    [{ url: "https://abc.supabase.co", publishableKey: "" }],
    [{ url: undefined, publishableKey: "k" }],
  ])("falla sin https o sin clave: %j", (input) => {
    expect(() => resolveSupabaseConfig(input)).toThrow(/EXPO_PUBLIC_SUPABASE/);
  });
});

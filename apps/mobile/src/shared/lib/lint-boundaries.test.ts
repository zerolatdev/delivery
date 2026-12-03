import path from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// Comprueba que las reglas de eslint.config.js disparan de verdad: si una ruta o un patrón deja
// de coincidir, el lint saldría en verde sin vigilar nada. Se lintea texto con una ruta ficticia.
const root = path.resolve(__dirname, "../../..");
const eslint = new ESLint({ cwd: root });

async function rulesFired(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, filePath) });
  if (!result) throw new Error(`ESLint no devolvió resultado para ${filePath}`);
  return result.messages.map((m) => m.ruleId ?? "parse-error");
}

describe("límites de la app móvil", () => {
  it("una ruta no importa internos de una feature", async () => {
    const code = 'export { deriveConnectionStatus } from "@/features/connection-status/model/connection-status";\n';
    expect(await rulesFired("app/probe.tsx", code)).toContain("import/no-restricted-paths");
  });

  it("una ruta sí puede importar el index.ts de una feature", async () => {
    const code = 'export { ConnectionBanner } from "@/features/connection-status";\n';
    expect(await rulesFired("app/probe.tsx", code)).not.toContain("import/no-restricted-paths");
  });

  it("shared no depende de ninguna feature", async () => {
    const code = 'export { ConnectionBanner } from "@/features/connection-status";\n';
    expect(await rulesFired("src/shared/lib/probe.ts", code)).toContain("import/no-restricted-paths");
  });

  it("model/ no importa React Native, Expo ni TanStack Query", async () => {
    for (const lib of ["react-native", "expo-network", "@tanstack/react-query", "react"]) {
      const code = `export * from "${lib}";\n`;
      expect(await rulesFired("src/features/connection-status/model/probe.ts", code), lib).toContain(
        "no-restricted-imports",
      );
    }
  });
});

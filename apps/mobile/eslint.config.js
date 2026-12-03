// Reglas de arquitectura de la app (CLAUDE.md, sección apps/mobile):
// - una feature no importa internos de otra: solo su index.ts;
// - app/ (rutas) usa las features solo por su index.ts;
// - model/ es lógica pura: sin React, React Native, Expo ni TanStack Query.
const fs = require("node:fs");
const path = require("node:path");
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

const featuresDir = path.join(__dirname, "src/features");
const features = fs.existsSync(featuresDir)
  ? fs.readdirSync(featuresDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
  : [];
const facades = (except = []) => features.filter((f) => !except.includes(f)).map((f) => `./${f}/index.ts`);

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist/*", ".expo/*"] },
  {
    // Archivos de configuración: corren en Node (CommonJS), no en la app.
    files: ["*.config.js"],
    languageOptions: { globals: { __dirname: "readonly", require: "readonly", module: "writable" } },
  },
  {
    rules: {
      "import/no-restricted-paths": [
        "error",
        {
          zones: [
            ...features.map((feature) => ({
              target: `./src/features/${feature}`,
              from: "./src/features",
              except: [`./${feature}`, ...facades([feature])],
              message: "Una feature solo importa el index.ts de otra feature.",
            })),
            {
              target: "./app",
              from: "./src/features",
              except: facades(),
              message: "Las rutas usan las features solo por su index.ts.",
            },
            { target: "./src/shared", from: "./src/features", message: "shared no depende de ninguna feature." },
          ],
        },
      ],
    },
  },
  {
    files: ["src/features/*/model/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["react", "react-native", "react-native-*", "expo", "expo-*", "@tanstack/*"],
              message: "model/ es lógica pura y se prueba sin React Native.",
            },
          ],
        },
      ],
    },
  },
]);

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    // Existing session restoration and preview effects need a separate refactor.
    rules: { "react-hooks/set-state-in-effect": "warn" },
  },
  globalIgnores(["test-results/**", "playwright-report/**"]),
]);

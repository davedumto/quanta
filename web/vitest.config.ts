import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    // tests/ holds node:test files (run by `node --test`), not Vitest suites.
    exclude: [...configDefaults.exclude, "tests/**"],
    css: true,
    setupFiles: ["./vitest.setup.ts"],
  },
});

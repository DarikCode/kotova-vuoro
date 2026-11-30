import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

// `base` is set by the deploy workflow for GitHub Pages (/kotova-vuorodemo/).
export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/i18n/index.ts"],
      // Copied in by the Animate UI registry; React-only helper, not app logic.
      exclude: [
        "src/lib/get-strict-context.tsx",
        // Environment glue only (reads settings / creates the client).
        "src/lib/config.ts",
        "src/lib/remote/client.ts",
      ],
      thresholds: { statements: 90, branches: 90, functions: 90, lines: 90 },
    },
  },
});

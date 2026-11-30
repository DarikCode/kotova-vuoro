import { defineConfig } from "vitest/config";
import base from "./vite.config";

/**
 * Integration tests against the local Supabase stack (npx supabase start).
 * They share one database, so files run one at a time.
 */
export default defineConfig({
  ...base,
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 20_000,
  },
});

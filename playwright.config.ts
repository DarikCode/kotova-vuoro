import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: the real app in real browsers against the local Supabase
 * stack (npx supabase start). All tests share one database and reset it
 * first, so they run one at a time.
 */
const PORT = 5174;
// The local stack's key (not a secret). CI passes the one `supabase status` reports.
const LOCAL_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: "fi-FI",
    timezoneId: "Europe/Helsinki",
    // The app's offline cache would only get in the way of a test.
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    // The production build, in its own folder and on its own port, so a running
    // `npm run dev` is left alone. Environment variables win over .env files,
    // so this build always talks to the local stack.
    command:
      `npx vite build --outDir dist-e2e --emptyOutDir --logLevel warn && ` +
      `npx vite preview --outDir dist-e2e --port ${PORT} --strictPort --host 127.0.0.1 --bypass-lock`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { VITE_SUPABASE_URL: "http://127.0.0.1:54321", VITE_SUPABASE_PUBLISHABLE_KEY: LOCAL_KEY },
  },
});

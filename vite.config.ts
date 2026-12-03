import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  plugins: [
    react(),
    tailwindcss(),
    // Installable app for the cleaners' phones. The service worker caches only
    // the app itself (HTML, JS, CSS, fonts, icons); data always comes live from
    // Supabase, which is a different origin and is never cached.
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Vuorokone",
        short_name: "Vuorokone",
        description: "Vuorojen suunnittelu ja sairauspoissaolojen kattaminen siivousyritykselle.",
        lang: "fi",
        display: "standalone",
        orientation: "portrait",
        background_color: "#0c0d10",
        theme_color: "#0c0d10",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Proxima Nova comes from Adobe Fonts, which may not be stored for
        // offline use; offline, the app falls back to the system font.
        globPatterns: ["**/*.{js,css,html,svg,png}"],
        // Sign-in links must reach the app, never a cached page.
        navigateFallbackDenylist: [/^\/auth\//],
      },
    }),
  ],
  server: { port: 5174, strictPort: true },
  preview: { port: 4174, strictPort: true },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/engine/**", "src/i18n/index.ts", "src/i18n/format.ts"],
      // Copied in by the Animate UI registry; React-only helper, not app logic.
      exclude: [
        "src/lib/get-strict-context.tsx",
        // Environment glue only (reads settings / creates the client).
        "src/lib/config.ts",
        "src/lib/supabase.ts",
      ],
      thresholds: { statements: 90, branches: 90, functions: 90, lines: 90 },
    },
  },
});

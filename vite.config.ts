import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

// `base` is set by the deploy workflow for GitHub Pages (/kotova-vuorodemo/).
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
        name: "Vuorokone – vuorojen kattaminen (demo)",
        short_name: "Vuorokone",
        description: "Demo: sairauspoissaolot ja vuorojen kattaminen siivousyritykselle. Fiktiivinen data.",
        lang: "fi",
        display: "standalone",
        orientation: "portrait",
        background_color: "#ffffff",
        theme_color: "#000c54",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Fonts: only the Latin subsets the Finnish/English UI actually uses.
        globPatterns: ["**/*.{js,css,html,svg,png}", "**/*-latin-*.woff2"],
      },
    }),
  ],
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

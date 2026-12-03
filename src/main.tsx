import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router";
import { router } from "@/app/router";
import { ADOBE_FONTS_PROJECT } from "@/lib/config";
import { loadAdobeFonts } from "@/lib/fonts";
import "@/styles/index.css";

loadAdobeFonts(ADOBE_FONTS_PROJECT);

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } },
});

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

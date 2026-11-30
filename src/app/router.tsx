import { createHashRouter } from "react-router";
import { AppLayout } from "@/app/AppLayout";
import { HomePage } from "@/app/HomePage";
import { PlaceholderPage } from "@/app/PlaceholderPage";

/*
 * Hash routing (#/tyonjohto) so deep links work on GitHub Pages,
 * which has no server-side rewrite to index.html.
 */
export const router = createHashRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "tyonjohto", element: <PlaceholderPage title="Työnjohto" step={5} /> },
      { path: "siivooja", element: <PlaceholderPage title="Siivoojan sovellus" step={9} /> },
      { path: "esihenkilo", element: <PlaceholderPage title="Esihenkilö" step={10} /> },
      { path: "*", element: <PlaceholderPage title="Sivua ei löytynyt" /> },
    ],
  },
]);

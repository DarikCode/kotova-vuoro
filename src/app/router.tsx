import { createHashRouter } from "react-router";
import { AppLayout } from "@/app/AppLayout";
import { HomePage } from "@/app/HomePage";
import { PlaceholderPage } from "@/app/PlaceholderPage";
import { DispatcherPage } from "@/app/dispatcher/DispatcherPage";

/*
 * Hash routing (#/tyonjohto) so deep links work on GitHub Pages,
 * which has no server-side rewrite to index.html.
 */
export const router = createHashRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "tyonjohto", element: <DispatcherPage /> },
      { path: "siivooja", element: <PlaceholderPage titleKey="page.cleanerApp" step={9} /> },
      { path: "esihenkilo", element: <PlaceholderPage titleKey="nav.supervisor" step={10} /> },
      { path: "*", element: <PlaceholderPage titleKey="page.notFound" /> },
    ],
  },
]);

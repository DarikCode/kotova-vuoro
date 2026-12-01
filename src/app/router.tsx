import { lazy } from "react";
import { createHashRouter } from "react-router";
import { AppLayout } from "@/app/AppLayout";
import { HomePage } from "@/app/HomePage";
import { PlaceholderPage } from "@/app/PlaceholderPage";
import { CleanerOnly, RoleHome, StaffOnly, SupervisorOnly } from "@/app/Gate";

// Each role's screen is its own chunk: the login page and a cleaner's phone
// never download the dispatcher board (AppLayout wraps them in Suspense).
const DispatcherPage = lazy(() => import("@/app/dispatcher/DispatcherPage").then((m) => ({ default: m.DispatcherPage })));
const CleanerPage = lazy(() => import("@/app/cleaner/CleanerPage").then((m) => ({ default: m.CleanerPage })));
const SupervisorPage = lazy(() => import("@/app/supervisor/SupervisorPage").then((m) => ({ default: m.SupervisorPage })));

/*
 * Hash routing (#/tyonjohto) so deep links work on GitHub Pages,
 * which has no server-side rewrite to index.html.
 */
export const router = createHashRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <RoleHome><HomePage /></RoleHome> },
      { path: "tyonjohto", element: <StaffOnly><DispatcherPage /></StaffOnly> },
      { path: "siivooja", element: <CleanerOnly><CleanerPage /></CleanerOnly> },
      { path: "esihenkilo", element: <SupervisorOnly><SupervisorPage /></SupervisorOnly> },
      { path: "*", element: <PlaceholderPage titleKey="page.notFound" /> },
    ],
  },
]);

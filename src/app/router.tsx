import { createHashRouter } from "react-router";
import { AppLayout } from "@/app/AppLayout";
import { HomePage } from "@/app/HomePage";
import { PlaceholderPage } from "@/app/PlaceholderPage";
import { DispatcherPage } from "@/app/dispatcher/DispatcherPage";
import { CleanerPage } from "@/app/cleaner/CleanerPage";
import { CleanerOnly, RoleHome, StaffOnly, SupervisorOnly } from "@/app/Gate";
import { SupervisorPage } from "@/app/supervisor/SupervisorPage";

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

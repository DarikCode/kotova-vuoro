import { createBrowserRouter } from "react-router";
import { AuthCallbackPage } from "@/app/pages/AuthCallbackPage";
import { ComingSoonPage } from "@/app/pages/ComingSoonPage";
import { WeekPage } from "@/app/pages/week/WeekPage";
import { MyWeekPage } from "@/app/pages/MyWeekPage";
import { LoginPage } from "@/app/pages/LoginPage";
import { MyTodayPage } from "@/app/pages/MyTodayPage";
import { NotFoundPage } from "@/app/pages/NotFoundPage";
import { CustomerPage } from "@/app/pages/customers/CustomerPage";
import { CustomersPage } from "@/app/pages/customers/CustomersPage";
import { PeoplePage } from "@/app/pages/PeoplePage";
import { PersonPage } from "@/app/pages/PersonPage";
import { ProfilePage } from "@/app/pages/ProfilePage";
import { SetPasswordPage } from "@/app/pages/SetPasswordPage";
import { SettingsPage } from "@/app/pages/SettingsPage";
import { TodayPage } from "@/app/pages/TodayPage";
import { HomeRedirect, OfficeOnly, RequireSession, Root } from "@/app/shell/guards";
import { OfficeLayout } from "@/app/shell/OfficeLayout";
import { PhoneLayout } from "@/app/shell/PhoneLayout";

export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: "/login", element: <LoginPage /> },
      { path: "/auth/callback", element: <AuthCallbackPage /> },
      {
        element: <RequireSession />,
        children: [
          { index: true, element: <HomeRedirect /> },
          { path: "set-password", element: <SetPasswordPage /> },
          {
            element: (
              <OfficeOnly>
                <OfficeLayout />
              </OfficeOnly>
            ),
            children: [
              { path: "today", element: <TodayPage /> },
              { path: "week", element: <WeekPage /> },
              { path: "people", element: <PeoplePage /> },
              { path: "people/:userId", element: <PersonPage /> },
              { path: "customers", element: <CustomersPage /> },
              { path: "customers/:customerId", element: <CustomerPage /> },
              { path: "reports", element: <ComingSoonPage titleKey="nav.reports" phase={3} /> },
              { path: "outbox", element: <ComingSoonPage titleKey="nav.outbox" phase={3} /> },
              { path: "settings", element: <SettingsPage /> },
              { path: "profile", element: <ProfilePage /> },
            ],
          },
          {
            path: "my",
            element: <PhoneLayout />,
            children: [
              { index: true, element: <MyTodayPage /> },
              { path: "week", element: <MyWeekPage /> },
              { path: "profile", element: <ProfilePage /> },
            ],
          },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);

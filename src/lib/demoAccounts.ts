/**
 * Fictional demo accounts (created by supabase/migrations/..._demo_users.sql).
 * The password is a published demo-only value so evaluators can sign in.
 */
export type Role = "dispatcher" | "supervisor" | "cleaner";

export const DEMO_PASSWORD = "Vuorokone-demo-2026";

export const DEMO_ACCOUNTS: { email: string; name: string; role: Role }[] = [
  { email: "tyonjohto@vuorokone.example", name: "Paula Paavola", role: "dispatcher" },
  { email: "esihenkilo@vuorokone.example", name: "Olli Ojala", role: "supervisor" },
  { email: "aino@vuorokone.example", name: "Aino Lehtinen", role: "cleaner" },
  { email: "mikko@vuorokone.example", name: "Mikko Salonen", role: "cleaner" },
];

/** Start page for each role after signing in. */
export const HOME_BY_ROLE: Record<Role, string> = {
  dispatcher: "/tyonjohto",
  supervisor: "/esihenkilo",
  cleaner: "/siivooja",
};

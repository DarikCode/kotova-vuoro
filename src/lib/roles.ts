/**
 * Roles and what each one may do. The database is the real gate (row-level
 * security and checked functions); these helpers only decide what the
 * interface shows, so nobody is offered a button that would be refused.
 */
export const ROLES = ["owner", "admin", "dispatcher", "supervisor", "cleaner"] as const;
export type Role = (typeof ROLES)[number];

export const isRole = (value: unknown): value is Role => typeof value === "string" && (ROLES as readonly string[]).includes(value);

/** Roles in a fixed, readable order without duplicates. */
export function sortRoles(roles: readonly Role[]): Role[] {
  return ROLES.filter((r) => roles.includes(r));
}

const has = (roles: readonly Role[], ...wanted: Role[]) => wanted.some((w) => roles.includes(w));

/** Office staff use the desktop app; someone who is only a cleaner uses the phone app. */
export const isOfficeUser = (roles: readonly Role[]) => has(roles, "owner", "admin", "dispatcher", "supervisor");
export const canManagePeople = (roles: readonly Role[]) => has(roles, "owner", "admin");
export const canEditCompany = (roles: readonly Role[]) => has(roles, "owner", "admin");
/** Plans the schedule and edits customers and sites. */
export const canPlan = (roles: readonly Role[]) => has(roles, "owner", "admin", "dispatcher");
/** Corrects check-in and check-out times before hours go to payroll. */
export const canFixHours = (roles: readonly Role[]) => has(roles, "owner", "admin", "supervisor");
export const canReadActivity = (roles: readonly Role[]) => has(roles, "owner", "admin", "supervisor");

/** Which roles this person may hand out. Only owners can make owners. */
export function assignableRoles(myRoles: readonly Role[]): Role[] {
  if (!canManagePeople(myRoles)) return [];
  return myRoles.includes("owner") ? [...ROLES] : ROLES.filter((r) => r !== "owner");
}

/** Whether this person may change or remove someone with `theirRoles`. Admins can't touch owners. */
export function canManageMember(myRoles: readonly Role[], theirRoles: readonly Role[]): boolean {
  if (!canManagePeople(myRoles)) return false;
  return myRoles.includes("owner") || !theirRoles.includes("owner");
}

/** Where to land after signing in. */
export function homePath(roles: readonly Role[]): string {
  return isOfficeUser(roles) ? "/today" : "/my";
}

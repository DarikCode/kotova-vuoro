/**
 * Reading and changing company data. Reads go straight to the tables (row-level
 * security decides what each person sees); every change goes through a
 * database function that checks the caller's role and logs what happened.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { reloadSession } from "@/app/session";
import { isRole, sortRoles, type Role } from "@/lib/roles";
import { requireSupabase } from "@/lib/supabase";

export interface Member {
  userId: string;
  displayName: string;
  email: string;
  roles: Role[];
  joinedAt: string;
}

export interface Invitation {
  id: string;
  email: string;
  displayName: string;
  roles: Role[];
  createdAt: string;
  expiresAt: string;
}

export interface ActivityEntry {
  id: number;
  kind: string;
  subject: string | null;
  actorName: string | null;
  at: string;
}

const roles = (v: unknown): Role[] => sortRoles(((v as string[]) ?? []).filter(isRole));
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

async function run<T>(promise: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

export const keys = {
  members: (c: string) => ["members", c] as const,
  invitations: (c: string) => ["invitations", c] as const,
  activity: (c: string) => ["activity", c] as const,
};

export function useMembers(companyId: string) {
  return useQuery({
    queryKey: keys.members(companyId),
    queryFn: async (): Promise<Member[]> => {
      const rows = await run(
        requireSupabase()
          .from("memberships")
          .select("user_id, roles, created_at, profile:profiles(display_name, email)")
          .eq("company_id", companyId),
      );
      return (rows ?? [])
        .map((r) => {
          const p = one(r.profile as { display_name: string; email: string } | { display_name: string; email: string }[] | null);
          return {
            userId: r.user_id as string,
            displayName: p?.display_name ?? "",
            email: p?.email ?? "",
            roles: roles(r.roles),
            joinedAt: r.created_at as string,
          };
        })
        .sort((a, b) => a.displayName.localeCompare(b.displayName, "fi"));
    },
  });
}

export function useInvitations(companyId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.invitations(companyId),
    enabled,
    queryFn: async (): Promise<Invitation[]> => {
      const rows = await run(
        requireSupabase()
          .from("invitations")
          .select("id, email, display_name, roles, created_at, expires_at")
          .eq("company_id", companyId)
          .is("accepted_at", null)
          .is("revoked_at", null)
          .order("created_at", { ascending: false }),
      );
      return (rows ?? []).map((r) => ({
        id: r.id as string,
        email: r.email as string,
        displayName: r.display_name as string,
        roles: roles(r.roles),
        createdAt: r.created_at as string,
        expiresAt: r.expires_at as string,
      }));
    },
  });
}

export function useActivity(companyId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.activity(companyId),
    enabled,
    queryFn: async (): Promise<ActivityEntry[]> => {
      const rows = await run(
        requireSupabase()
          .from("activity_log")
          .select("id, kind, subject, at, actor:profiles(display_name)")
          .eq("company_id", companyId)
          .order("at", { ascending: false })
          .limit(20),
      );
      return (rows ?? []).map((r) => ({
        id: r.id as number,
        kind: r.kind as string,
        subject: (r.subject as string | null) ?? null,
        actorName: one(r.actor as { display_name: string } | { display_name: string }[] | null)?.display_name ?? null,
        at: r.at as string,
      }));
    },
  });
}

/** Refreshes everything that can change after a people or company action. */
function useRefresh(companyId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.members(companyId) }),
      qc.invalidateQueries({ queryKey: keys.invitations(companyId) }),
      qc.invalidateQueries({ queryKey: keys.activity(companyId) }),
    ]);
}

export function useInviteMember(companyId: string) {
  const refresh = useRefresh(companyId);
  return useMutation({
    mutationFn: (v: { email: string; displayName: string; roles: Role[] }) =>
      run(
        requireSupabase().rpc("invite_member", {
          p_company: companyId,
          p_email: v.email,
          p_display_name: v.displayName,
          p_roles: v.roles,
        }),
      ),
    onSuccess: refresh,
  });
}

export function useRevokeInvitation(companyId: string) {
  const refresh = useRefresh(companyId);
  return useMutation({
    mutationFn: (id: string) => run(requireSupabase().rpc("revoke_invitation", { p_invitation: id })),
    onSuccess: refresh,
  });
}

export function useSetMemberRoles(companyId: string) {
  const refresh = useRefresh(companyId);
  return useMutation({
    mutationFn: (v: { userId: string; roles: Role[] }) =>
      run(requireSupabase().rpc("set_member_roles", { p_company: companyId, p_user: v.userId, p_roles: v.roles })),
    onSuccess: async () => {
      await refresh();
      await reloadSession();
    },
  });
}

export function useRemoveMember(companyId: string) {
  const refresh = useRefresh(companyId);
  return useMutation({
    mutationFn: (userId: string) => run(requireSupabase().rpc("remove_member", { p_company: companyId, p_user: userId })),
    onSuccess: refresh,
  });
}

export function useUpdateCompany(companyId: string) {
  const refresh = useRefresh(companyId);
  return useMutation({
    mutationFn: (v: { name: string; timeZone: string; locale: string }) =>
      run(
        requireSupabase().rpc("update_company", {
          p_company: companyId,
          p_name: v.name,
          p_time_zone: v.timeZone,
          p_locale: v.locale,
        }),
      ),
    onSuccess: async () => {
      await refresh();
      await reloadSession();
    },
  });
}

export function useUpdateProfile(userId: string) {
  return useMutation({
    mutationFn: (v: { displayName: string; locale: string }) =>
      run(requireSupabase().from("profiles").update({ display_name: v.displayName, locale: v.locale }).eq("id", userId)),
    onSuccess: reloadSession,
  });
}

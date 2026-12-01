/**
 * Setup data hooks (Phase 1): areas, skills, travel times, cleaner details,
 * customers and sites. Row-level security decides who sees and edits what;
 * these hooks only fetch and save.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requireSupabase } from "@/lib/supabase";

export interface Area {
  id: string;
  name: string;
}
export interface Skill {
  id: string;
  name: string;
}
export type TravelMap = Map<string, number>;
export const travelKey = (a: string, b: string) => `${a}|${b}`;

export interface WorkerProfile {
  homeAreaId: string | null;
  skillIds: string[];
  weeklyMaxMin: number;
  preferredWeeklyMin: number | null;
  dailyMaxMin: number;
  employmentStart: string | null;
  employmentEnd: string | null;
  phone: string | null;
  notes: string | null;
}

export const DEFAULT_WORKER: WorkerProfile = {
  homeAreaId: null,
  skillIds: [],
  weeklyMaxMin: 2400,
  preferredWeeklyMin: null,
  dailyMaxMin: 600,
  employmentStart: null,
  employmentEnd: null,
  phone: null,
  notes: null,
};

export type CustomerKind = "home" | "business";
export type NoticeChannel = "sms" | "email" | "none";

export interface Customer {
  id: string;
  name: string;
  kind: CustomerKind;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  language: "fi" | "en" | "sv";
  noticeChannel: NoticeChannel;
  notes: string | null;
  archivedAt: string | null;
}

export interface Site {
  id: string;
  customerId: string;
  name: string | null;
  address: string;
  postalCode: string | null;
  city: string | null;
  areaId: string | null;
  defaultDurationMin: number;
  windowStartMin: number | null;
  windowEndMin: number | null;
  checklist: string | null;
  notes: string | null;
  archivedAt: string | null;
  skillIds: string[];
  preferredIds: string[];
  blockedIds: string[];
  access: string | null;
}

export interface CustomerListItem extends Customer {
  sites: { id: string; address: string; areaId: string | null; archivedAt: string | null }[];
}

export async function run<T>(promise: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

/** For inserts that return the new row: a missing row is an error. */
export async function runOne<T>(promise: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const data = await run(promise);
  if (data === null || data === undefined) throw new Error("not_found");
  return data;
}

const db = () => requireSupabase();

export const setupKeys = {
  areas: (c: string) => ["areas", c] as const,
  skills: (c: string) => ["skills", c] as const,
  travel: (c: string) => ["travel", c] as const,
  worker: (c: string, u: string) => ["worker", c, u] as const,
  customers: (c: string) => ["customers", c] as const,
  customer: (id: string) => ["customer", id] as const,
};

// ---------------------------------------------------------------- areas & skills

export function useAreas(companyId: string) {
  return useQuery({
    queryKey: setupKeys.areas(companyId),
    queryFn: async (): Promise<Area[]> =>
      ((await run(db().from("areas").select("id, name").eq("company_id", companyId))) ?? [])
        .map((r) => ({ id: r.id as string, name: r.name as string }))
        .sort((a, b) => a.name.localeCompare(b.name, "fi")),
  });
}

export function useSkills(companyId: string) {
  return useQuery({
    queryKey: setupKeys.skills(companyId),
    queryFn: async (): Promise<Skill[]> =>
      ((await run(db().from("skills").select("id, name").eq("company_id", companyId))) ?? [])
        .map((r) => ({ id: r.id as string, name: r.name as string }))
        .sort((a, b) => a.name.localeCompare(b.name, "fi")),
  });
}

export function useTravelTimes(companyId: string) {
  return useQuery({
    queryKey: setupKeys.travel(companyId),
    queryFn: async (): Promise<TravelMap> => {
      const rows = await run(db().from("travel_times").select("from_area, to_area, minutes").eq("company_id", companyId));
      return new Map((rows ?? []).map((r) => [travelKey(r.from_area as string, r.to_area as string), r.minutes as number]));
    },
  });
}

export function useInvalidate(...keys: (readonly unknown[])[]) {
  const qc = useQueryClient();
  return () => Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export function useAddArea(companyId: string) {
  const done = useInvalidate(setupKeys.areas(companyId));
  return useMutation({
    mutationFn: (name: string) => run(db().from("areas").insert({ company_id: companyId, name: name.trim() })),
    onSuccess: done,
  });
}

export function useDeleteArea(companyId: string) {
  const done = useInvalidate(setupKeys.areas(companyId), setupKeys.travel(companyId), setupKeys.customers(companyId));
  return useMutation({ mutationFn: (id: string) => run(db().from("areas").delete().eq("id", id)), onSuccess: done });
}

export function useAddSkill(companyId: string) {
  const done = useInvalidate(setupKeys.skills(companyId));
  return useMutation({
    mutationFn: (name: string) => run(db().from("skills").insert({ company_id: companyId, name: name.trim() })),
    onSuccess: done,
  });
}

export function useDeleteSkill(companyId: string) {
  const done = useInvalidate(setupKeys.skills(companyId));
  return useMutation({ mutationFn: (id: string) => run(db().from("skills").delete().eq("id", id)), onSuccess: done });
}

export function useSetTravelTime(companyId: string) {
  const done = useInvalidate(setupKeys.travel(companyId));
  return useMutation({
    mutationFn: (v: { from: string; to: string; minutes: number | null }) =>
      run(db().rpc("set_travel_time", { p_company: companyId, p_from: v.from, p_to: v.to, p_minutes: v.minutes })),
    onSuccess: done,
  });
}

// ---------------------------------------------------------------- cleaner details

export function useWorkerProfile(companyId: string, userId: string) {
  return useQuery({
    queryKey: setupKeys.worker(companyId, userId),
    queryFn: async (): Promise<WorkerProfile> => {
      const [p, skills] = await Promise.all([
        run(db().from("worker_profiles").select("*").eq("company_id", companyId).eq("user_id", userId).maybeSingle()),
        run(db().from("worker_skills").select("skill_id").eq("company_id", companyId).eq("user_id", userId)),
      ]);
      const skillIds = (skills ?? []).map((s) => s.skill_id as string);
      if (!p) return { ...DEFAULT_WORKER, skillIds };
      return {
        homeAreaId: (p.home_area_id as string | null) ?? null,
        skillIds,
        weeklyMaxMin: p.weekly_max_min as number,
        preferredWeeklyMin: (p.preferred_weekly_min as number | null) ?? null,
        dailyMaxMin: p.daily_max_min as number,
        employmentStart: (p.employment_start as string | null) ?? null,
        employmentEnd: (p.employment_end as string | null) ?? null,
        phone: (p.phone as string | null) ?? null,
        notes: (p.notes as string | null) ?? null,
      };
    },
  });
}

export function useSaveWorkerProfile(companyId: string, userId: string) {
  const done = useInvalidate(setupKeys.worker(companyId, userId), ["activity", companyId]);
  return useMutation({
    mutationFn: (w: WorkerProfile) =>
      run(
        db().rpc("set_worker_profile", {
          p_company: companyId,
          p_user: userId,
          p_home_area: w.homeAreaId,
          p_skill_ids: w.skillIds,
          p_weekly_max_min: w.weeklyMaxMin,
          p_preferred_weekly_min: w.preferredWeeklyMin,
          p_daily_max_min: w.dailyMaxMin,
          p_employment_start: w.employmentStart,
          p_employment_end: w.employmentEnd,
          p_phone: w.phone,
          p_notes: w.notes,
        }),
      ),
    onSuccess: done,
  });
}

// ---------------------------------------------------------------- customers & sites

export type Row = Record<string, unknown>;
export const str = (v: unknown) => (v as string | null) ?? null;

function toCustomer(r: Row): Customer {
  return {
    id: r.id as string,
    name: r.name as string,
    kind: r.kind as CustomerKind,
    contactName: str(r.contact_name),
    phone: str(r.phone),
    email: str(r.email),
    language: r.language as Customer["language"],
    noticeChannel: r.notice_channel as NoticeChannel,
    notes: str(r.notes),
    archivedAt: str(r.archived_at),
  };
}

const CUSTOMER_COLS = "id, name, kind, contact_name, phone, email, language, notice_channel, notes, archived_at";

export function useCustomers(companyId: string) {
  return useQuery({
    queryKey: setupKeys.customers(companyId),
    queryFn: async (): Promise<CustomerListItem[]> => {
      const rows = await run(
        db().from("customers").select(`${CUSTOMER_COLS}, sites(id, address, area_id, archived_at)`).eq("company_id", companyId),
      );
      return (rows ?? [])
        .map((r) => ({
          ...toCustomer(r),
          sites: ((r.sites as Row[]) ?? []).map((s) => ({
            id: s.id as string,
            address: s.address as string,
            areaId: str(s.area_id),
            archivedAt: str(s.archived_at),
          })),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "fi"));
    },
  });
}

export function useCustomer(customerId: string) {
  return useQuery({
    queryKey: setupKeys.customer(customerId),
    queryFn: async (): Promise<{ customer: Customer; sites: Site[] } | null> => {
      const c = await run(db().from("customers").select(CUSTOMER_COLS).eq("id", customerId).maybeSingle());
      if (!c) return null;
      const sites = await run(
        db()
          .from("sites")
          .select("*, site_skills(skill_id), site_people(user_id, kind)")
          .eq("customer_id", customerId)
          .order("created_at"),
      );
      const ids = (sites ?? []).map((s) => s.id as string);
      // Door codes are readable by planners only; for others this returns nothing.
      const access = ids.length ? ((await run(db().from("site_access").select("site_id, instructions").in("site_id", ids))) ?? []) : [];
      const accessBySite = new Map(access.map((a) => [a.site_id as string, a.instructions as string]));
      return {
        customer: toCustomer(c),
        sites: (sites ?? []).map((s) => {
          const people = (s.site_people as { user_id: string; kind: string }[]) ?? [];
          return {
            id: s.id as string,
            customerId: s.customer_id as string,
            name: str(s.name),
            address: s.address as string,
            postalCode: str(s.postal_code),
            city: str(s.city),
            areaId: str(s.area_id),
            defaultDurationMin: s.default_duration_min as number,
            windowStartMin: (s.window_start_min as number | null) ?? null,
            windowEndMin: (s.window_end_min as number | null) ?? null,
            checklist: str(s.checklist),
            notes: str(s.notes),
            archivedAt: str(s.archived_at),
            skillIds: ((s.site_skills as { skill_id: string }[]) ?? []).map((x) => x.skill_id),
            preferredIds: people.filter((p) => p.kind === "preferred").map((p) => p.user_id),
            blockedIds: people.filter((p) => p.kind === "blocked").map((p) => p.user_id),
            access: accessBySite.get(s.id as string) ?? null,
          };
        }),
      };
    },
  });
}

export type CustomerInput = Omit<Customer, "id" | "archivedAt">;
export type SiteInput = Omit<Site, "id" | "customerId" | "archivedAt">;

const customerRow = (c: CustomerInput) => ({
  name: c.name.trim(),
  kind: c.kind,
  contact_name: c.contactName?.trim() || null,
  phone: c.phone?.trim() || null,
  email: c.email?.trim() || null,
  language: c.language,
  notice_channel: c.noticeChannel,
  notes: c.notes?.trim() || null,
});

const siteRow = (s: SiteInput) => ({
  name: s.name?.trim() || null,
  address: s.address.trim(),
  postal_code: s.postalCode?.trim() || null,
  city: s.city?.trim() || null,
  area_id: s.areaId,
  default_duration_min: s.defaultDurationMin,
  window_start_min: s.windowStartMin,
  window_end_min: s.windowEndMin,
  checklist: s.checklist?.trim() || null,
  notes: s.notes?.trim() || null,
});

/** Writes a site's skills, preferred and blocked cleaners and door code to match the form. */
async function syncSiteDetails(companyId: string, siteId: string, s: SiteInput, canSeeAccess: boolean) {
  await run(db().from("site_skills").delete().eq("site_id", siteId));
  if (s.skillIds.length) {
    await run(db().from("site_skills").insert(s.skillIds.map((skill_id) => ({ company_id: companyId, site_id: siteId, skill_id }))));
  }
  await run(db().from("site_people").delete().eq("site_id", siteId));
  const people = [
    ...s.preferredIds.map((user_id) => ({ company_id: companyId, site_id: siteId, user_id, kind: "preferred" })),
    ...s.blockedIds.filter((id) => !s.preferredIds.includes(id)).map((user_id) => ({ company_id: companyId, site_id: siteId, user_id, kind: "blocked" })),
  ];
  if (people.length) await run(db().from("site_people").insert(people));
  if (canSeeAccess) {
    const text = s.access?.trim();
    if (text) {
      await run(db().from("site_access").upsert({ site_id: siteId, company_id: companyId, instructions: text }));
    } else {
      await run(db().from("site_access").update({ instructions: "" }).eq("site_id", siteId).neq("instructions", ""));
    }
  }
}

export function useCreateCustomer(companyId: string) {
  const done = useInvalidate(setupKeys.customers(companyId));
  return useMutation({
    mutationFn: async (v: { customer: CustomerInput; site: SiteInput; canSeeAccess: boolean }): Promise<string> => {
      const c = await runOne(db().from("customers").insert({ company_id: companyId, ...customerRow(v.customer) }).select("id").single());
      const site = await runOne(
        db().from("sites").insert({ company_id: companyId, customer_id: c.id, ...siteRow(v.site) }).select("id").single(),
      );
      await syncSiteDetails(companyId, site.id as string, v.site, v.canSeeAccess);
      return c.id as string;
    },
    onSuccess: done,
  });
}

export function useUpdateCustomer(companyId: string, customerId: string) {
  const done = useInvalidate(setupKeys.customers(companyId), setupKeys.customer(customerId));
  return useMutation({
    mutationFn: (c: CustomerInput) => run(db().from("customers").update(customerRow(c)).eq("id", customerId)),
    onSuccess: done,
  });
}

export function useArchiveCustomer(companyId: string, customerId: string) {
  const done = useInvalidate(setupKeys.customers(companyId), setupKeys.customer(customerId));
  return useMutation({
    mutationFn: (archive: boolean) =>
      run(db().from("customers").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", customerId)),
    onSuccess: done,
  });
}

export function useSaveSite(companyId: string, customerId: string) {
  const done = useInvalidate(setupKeys.customers(companyId), setupKeys.customer(customerId));
  return useMutation({
    mutationFn: async (v: { id: string | null; site: SiteInput; canSeeAccess: boolean }) => {
      let id = v.id;
      if (id) {
        await run(db().from("sites").update(siteRow(v.site)).eq("id", id));
      } else {
        const row = await runOne(
          db().from("sites").insert({ company_id: companyId, customer_id: customerId, ...siteRow(v.site) }).select("id").single(),
        );
        id = row.id as string;
      }
      await syncSiteDetails(companyId, id, v.site, v.canSeeAccess);
    },
    onSuccess: done,
  });
}

export function useArchiveSite(companyId: string, customerId: string) {
  const done = useInvalidate(setupKeys.customers(companyId), setupKeys.customer(customerId));
  return useMutation({
    mutationFn: (v: { id: string; archive: boolean }) =>
      run(db().from("sites").update({ archived_at: v.archive ? new Date().toISOString() : null }).eq("id", v.id)),
    onSuccess: done,
  });
}

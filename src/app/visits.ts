/**
 * Agreements (how often a site is cleaned) and the visits the database
 * generates from them. Generation itself runs in the database: on save, from
 * the planner's "Create visits" button and every night.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays } from "@/lib/datetime";
import { OFFER_MINUTES, type AcceptResult, type StoredOfferStatus } from "@/lib/offers";
import type { Nth, Recurrence, Weekday } from "@/lib/recurrence";
import { requireSupabase } from "@/lib/supabase";
import { run, runOne, str, useInvalidate, type Row } from "@/app/setupData";

export interface Agreement {
  id: string;
  siteId: string;
  recurrence: Recurrence;
  startMin: number;
  durationMin: number;
  defaultCleanerId: string | null;
  startsOn: string;
  endsOn: string | null;
  notes: string | null;
  archivedAt: string | null;
}

export type AgreementInput = Omit<Agreement, "id" | "siteId" | "archivedAt">;

export interface Visit {
  id: string;
  siteId: string;
  agreementId: string | null;
  onDate: string;
  startsAt: Date;
  endsAt: Date;
  durationMin: number;
  cleanerId: string | null;
  status: "planned" | "cancelled";
  publishedAt: string | null;
  detached: boolean;
  address: string;
  areaId: string | null;
  customerId: string;
  customerName: string;
  requiredSkillIds: string[];
  preferredIds: string[];
  blockedIds: string[];
  overrideReason: string | null;
  /** Who had the visit before an absence freed it up. */
  previousCleanerId: string | null;
  /** Differs from what the cleaners have seen. */
  publishPending: boolean;
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
}

const db = () => requireSupabase();

/** Screens used during the working day refresh this often (and on focus). */
const LIVE_MS = 60_000;

export const visitKeys = {
  agreements: (customerId: string) => ["agreements", customerId] as const,
  visits: (companyId: string) => ["visits", companyId] as const,
  week: (companyId: string, monday: string) => ["visits", companyId, monday] as const,
};

const AGREEMENT_COLS =
  "id, site_id, kind, interval_weeks, weekdays, nth, weekday, start_min, duration_min, default_cleaner_id, starts_on, ends_on, notes, archived_at";

export function toAgreement(r: Row): Agreement {
  const recurrence: Recurrence =
    r.kind === "monthly"
      ? { kind: "monthly", nth: r.nth as Nth, weekday: r.weekday as Weekday }
      : { kind: "weekly", intervalWeeks: r.interval_weeks as number, weekdays: [...((r.weekdays as Weekday[]) ?? [])].sort() };
  return {
    id: r.id as string,
    siteId: r.site_id as string,
    recurrence,
    startMin: r.start_min as number,
    durationMin: r.duration_min as number,
    defaultCleanerId: str(r.default_cleaner_id),
    startsOn: r.starts_on as string,
    endsOn: str(r.ends_on),
    notes: str(r.notes),
    archivedAt: str(r.archived_at),
  };
}

export function agreementRow(a: AgreementInput) {
  const r = a.recurrence;
  return {
    kind: r.kind,
    interval_weeks: r.kind === "weekly" ? r.intervalWeeks : 1,
    weekdays: r.kind === "weekly" ? [...new Set(r.weekdays)].sort() : [],
    nth: r.kind === "monthly" ? r.nth : null,
    weekday: r.kind === "monthly" ? r.weekday : null,
    start_min: a.startMin,
    duration_min: a.durationMin,
    default_cleaner_id: a.defaultCleanerId,
    starts_on: a.startsOn,
    ends_on: a.endsOn,
    notes: a.notes?.trim() || null,
  };
}

/** Every agreement for the customer's sites, ended ones included. */
export function useCustomerAgreements(customerId: string) {
  return useQuery({
    queryKey: visitKeys.agreements(customerId),
    queryFn: async (): Promise<Agreement[]> => {
      const rows = await run(
        db().from("agreements").select(`${AGREEMENT_COLS}, site:sites!inner(customer_id)`).eq("site.customer_id", customerId).order("created_at"),
      );
      return (rows ?? []).map(toAgreement);
    },
  });
}

/** Saves an agreement and rebuilds its upcoming visits. Resolves to how many visits it now has in the next four weeks. */
export function useSaveAgreement(companyId: string, customerId: string) {
  const done = useInvalidate(visitKeys.agreements(customerId), visitKeys.visits(companyId));
  return useMutation({
    mutationFn: async (v: { id: string | null; siteId: string; agreement: AgreementInput }): Promise<number> => {
      let id = v.id;
      if (id) {
        await run(db().from("agreements").update(agreementRow(v.agreement)).eq("id", id));
      } else {
        const row = await runOne(
          db()
            .from("agreements")
            .insert({ company_id: companyId, site_id: v.siteId, ...agreementRow(v.agreement) })
            .select("id")
            .single(),
        );
        id = row.id as string;
      }
      return (await run(db().rpc("apply_agreement_changes", { p_agreement: id }))) as number;
    },
    onSuccess: done,
  });
}

/** Ends an agreement; its upcoming visits that nobody edited by hand go away. */
export function useEndAgreement(companyId: string, customerId: string) {
  const done = useInvalidate(visitKeys.agreements(customerId), visitKeys.visits(companyId));
  return useMutation({
    mutationFn: async (id: string) => {
      await run(db().from("agreements").update({ archived_at: new Date().toISOString() }).eq("id", id));
      await run(db().rpc("apply_agreement_changes", { p_agreement: id }));
    },
    onSuccess: done,
  });
}

export function toVisit(r: Row): Visit {
  const site = (Array.isArray(r.site) ? r.site[0] : r.site) as Row;
  const customer = (Array.isArray(site.customer) ? site.customer[0] : site.customer) as Row;
  const people = (site.site_people as { user_id: string; kind: string }[] | undefined) ?? [];
  return {
    id: r.id as string,
    siteId: r.site_id as string,
    agreementId: str(r.agreement_id),
    onDate: r.on_date as string,
    startsAt: new Date(r.starts_at as string),
    endsAt: new Date(r.ends_at as string),
    durationMin: r.duration_min as number,
    cleanerId: str(r.cleaner_id),
    status: r.status as Visit["status"],
    publishedAt: str(r.published_at),
    detached: Boolean(r.detached),
    address: site.address as string,
    areaId: str(site.area_id),
    customerId: customer.id as string,
    customerName: customer.name as string,
    requiredSkillIds: ((site.site_skills as { skill_id: string }[] | undefined) ?? []).map((x) => x.skill_id),
    preferredIds: people.filter((p) => p.kind === "preferred").map((p) => p.user_id),
    blockedIds: people.filter((p) => p.kind === "blocked").map((p) => p.user_id),
    overrideReason: str(r.override_reason),
    previousCleanerId: str(r.previous_cleaner_id),
    publishPending: Boolean(r.publish_pending),
    checkedInAt: r.checked_in_at ? new Date(r.checked_in_at as string) : null,
    checkedOutAt: r.checked_out_at ? new Date(r.checked_out_at as string) : null,
  };
}

const VISIT_COLS =
  "id, site_id, agreement_id, on_date, starts_at, ends_at, duration_min, cleaner_id, status, published_at, publish_pending, detached, override_reason, previous_cleaner_id, checked_in_at, checked_out_at, site:sites(address, area_id, customer:customers(id, name), site_skills(skill_id), site_people(user_id, kind))";

/**
 * Visits of the week that starts on `monday`, plus the Sunday before and the
 * Monday after (rest times between weeks). Use `inWeek` to show just the week.
 */
export function useWeekVisits(companyId: string, monday: string, live = false) {
  return useQuery({
    queryKey: visitKeys.week(companyId, monday),
    refetchInterval: live ? LIVE_MS : false,
    queryFn: async (): Promise<Visit[]> => {
      const rows = await run(
        db()
          .from("visits")
          .select(VISIT_COLS)
          .eq("company_id", companyId)
          .gte("on_date", addDays(monday, -1))
          .lte("on_date", addDays(monday, 7))
          .order("starts_at"),
      );
      return (rows ?? []).map(toVisit);
    },
  });
}

export const inWeek = (visits: Visit[], monday: string): Visit[] => {
  const sunday = addDays(monday, 6);
  return visits.filter((v) => v.onDate >= monday && v.onDate <= sunday);
};

export interface Cleaner {
  id: string;
  name: string;
  homeAreaId: string | null;
  skillIds: string[];
  weeklyMaxMin: number;
  dailyMaxMin: number;
  employmentStart: string | null;
  employmentEnd: string | null;
}

/** Everyone with the cleaner role, with their work details. */
export function useCleaners(companyId: string) {
  return useQuery({
    queryKey: ["cleaners", companyId],
    queryFn: async (): Promise<Cleaner[]> => {
      const [members, profiles, skills] = await Promise.all([
        run(db().from("memberships").select("user_id, roles, profile:profiles(display_name)").eq("company_id", companyId).contains("roles", ["cleaner"])),
        run(db().from("worker_profiles").select("*").eq("company_id", companyId)),
        run(db().from("worker_skills").select("user_id, skill_id").eq("company_id", companyId)),
      ]);
      const byUser = new Map((profiles ?? []).map((p) => [p.user_id as string, p]));
      return (members ?? [])
        .map((m) => {
          const id = m.user_id as string;
          const p = byUser.get(id);
          const profile = (Array.isArray(m.profile) ? m.profile[0] : m.profile) as { display_name: string } | null;
          return {
            id,
            name: profile?.display_name ?? "",
            homeAreaId: str(p?.home_area_id),
            skillIds: (skills ?? []).filter((k) => k.user_id === id).map((k) => k.skill_id as string),
            weeklyMaxMin: (p?.weekly_max_min as number | undefined) ?? 2400,
            dailyMaxMin: (p?.daily_max_min as number | undefined) ?? 600,
            employmentStart: str(p?.employment_start),
            employmentEnd: str(p?.employment_end),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, "fi"));
    },
  });
}

/**
 * Gives a visit to a cleaner (or nobody). A reason is needed when soft rules
 * are broken. With `publish`, the change reaches the phones at once (same-day
 * changes); otherwise it waits for the week to be published.
 */
export function useAssignVisit(companyId: string) {
  const done = useInvalidate(visitKeys.visits(companyId));
  return useMutation({
    mutationFn: async (v: { visitId: string; cleanerId: string | null; reason: string | null; publish?: boolean }) => {
      await run(db().from("visits").update({ cleaner_id: v.cleanerId, override_reason: v.reason?.trim() || null }).eq("id", v.visitId));
      if (v.publish) await run(db().rpc("publish_visits", { p_company: companyId, p_ids: [v.visitId] }));
    },
    onSuccess: done,
  });
}

export function useSetVisitCancelled(companyId: string) {
  const done = useInvalidate(visitKeys.visits(companyId));
  return useMutation({
    mutationFn: async (v: { visitId: string; cancelled: boolean; publish?: boolean }) => {
      await run(db().from("visits").update({ status: v.cancelled ? "cancelled" : "planned" }).eq("id", v.visitId));
      if (v.publish) await run(db().rpc("publish_visits", { p_company: companyId, p_ids: [v.visitId] }));
    },
    onSuccess: done,
  });
}

// ---------------------------------------------------------------- absences

export interface Absence {
  id: string;
  userId: string;
  startsOn: string;
  endsOn: string;
}

const toAbsence = (r: Row): Absence => ({
  id: r.id as string,
  userId: r.user_id as string,
  startsOn: r.starts_on as string,
  endsOn: r.ends_on as string,
});

/** Absences that touch the dates from `from` to `to`. The office sees everyone's; a cleaner their own. */
export function useAbsences(companyId: string, from: string, to: string, live = false) {
  return useQuery({
    queryKey: ["absences", companyId, from, to],
    refetchInterval: live ? LIVE_MS : false,
    queryFn: async (): Promise<Absence[]> => {
      const rows = await run(
        db().from("absences").select("id, user_id, starts_on, ends_on").eq("company_id", companyId).lte("starts_on", to).gte("ends_on", from).order("starts_on"),
      );
      return (rows ?? []).map(toAbsence);
    },
  });
}

/** Reports someone away. Resolves to how many of their visits now need someone else. */
export function useReportAbsence(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { userId: string; from: string; to: string }): Promise<number> =>
      (await run(db().rpc("report_absence", { p_company: companyId, p_user: v.userId, p_from: v.from, p_to: v.to }))) as number,
    onSuccess: () =>
      Promise.all(["absences", "visits", "my-visits", "activity"].map((k) => qc.invalidateQueries({ queryKey: [k, companyId] }))),
  });
}

export function useEndAbsence(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; lastDay: string }) => run(db().rpc("end_absence", { p_absence: v.id, p_last_day: v.lastDay })),
    onSuccess: () => Promise.all(["absences", "activity"].map((k) => qc.invalidateQueries({ queryKey: [k, companyId] }))),
  });
}

/** Sends the week's changes to the cleaners' phones. Resolves to how many visits changed. */
export function usePublishWeek(companyId: string) {
  const done = useInvalidate(visitKeys.visits(companyId), ["activity", companyId], ["notices", companyId]);
  return useMutation({
    mutationFn: async (monday: string): Promise<number> => (await run(db().rpc("publish_week", { p_company: companyId, p_monday: monday }))) as number,
    onSuccess: done,
  });
}

export interface MyVisit {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: "planned" | "cancelled";
  customerName: string;
  address: string;
  postalCode: string | null;
  city: string | null;
  areaName: string | null;
  checklist: string | null;
  siteNotes: string | null;
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
}

/** The signed-in cleaner's published visits between two dates. */
export function useMyVisits(companyId: string, from: string, to: string) {
  return useQuery({
    queryKey: ["my-visits", companyId, from, to],
    refetchInterval: LIVE_MS,
    queryFn: async (): Promise<MyVisit[]> => {
      const rows = (await run(db().rpc("my_visits", { p_company: companyId, p_from: from, p_to: to }))) as Row[] | null;
      return (rows ?? []).map((r) => ({
        id: r.id as string,
        startsAt: new Date(r.starts_at as string),
        endsAt: new Date(r.ends_at as string),
        status: r.status as MyVisit["status"],
        customerName: r.customer_name as string,
        address: r.address as string,
        postalCode: str(r.postal_code),
        city: str(r.city),
        areaName: str(r.area_name),
        checklist: str(r.checklist),
        siteNotes: str(r.site_notes),
        checkedInAt: r.checked_in_at ? new Date(r.checked_in_at as string) : null,
        checkedOutAt: r.checked_out_at ? new Date(r.checked_out_at as string) : null,
      }));
    },
  });
}

/** Fills the next four weeks from all agreements now. Resolves to how many visits were created. */
export function useGenerateVisits(companyId: string) {
  const done = useInvalidate(visitKeys.visits(companyId));
  return useMutation({
    mutationFn: async (weeks: number): Promise<number> => (await run(db().rpc("generate_visits", { p_company: companyId, p_weeks: weeks }))) as number,
    onSuccess: done,
  });
}

// ---------------------------------------------------------------- offers

export interface Offer {
  id: string;
  visitId: string;
  cleanerId: string;
  status: StoredOfferStatus;
  sentAt: Date;
  expiresAt: Date;
}

/** Offers sent in the last two days (the office's Today screen). */
export function useOffers(companyId: string) {
  return useQuery({
    queryKey: ["offers", companyId],
    refetchInterval: 30_000,
    queryFn: async (): Promise<Offer[]> => {
      const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
      const rows = await run(
        db().from("offers").select("id, visit_id, cleaner_id, status, sent_at, expires_at").eq("company_id", companyId).gte("sent_at", since).order("sent_at"),
      );
      return (rows ?? []).map((r) => ({
        id: r.id as string,
        visitId: r.visit_id as string,
        cleanerId: r.cleaner_id as string,
        status: r.status as StoredOfferStatus,
        sentAt: new Date(r.sent_at as string),
        expiresAt: new Date(r.expires_at as string),
      }));
    },
  });
}

export function useSendOffers(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { visitId: string; cleanerIds: string[] }): Promise<number> =>
      (await run(db().rpc("offer_visit", { p_visit: v.visitId, p_cleaners: v.cleanerIds, p_minutes: OFFER_MINUTES }))) as number,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["offers", companyId] }),
  });
}

export function useWithdrawOffers(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (visitId: string) => run(db().rpc("withdraw_offers", { p_visit: visitId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["offers", companyId] }),
  });
}

export interface MyOffer {
  id: string;
  expiresAt: Date;
  startsAt: Date;
  endsAt: Date;
  customerName: string;
  address: string;
  areaName: string | null;
}

/** Offers waiting for the signed-in cleaner's answer. */
export function useMyOffers(companyId: string) {
  return useQuery({
    queryKey: ["my-offers", companyId],
    refetchInterval: 30_000,
    queryFn: async (): Promise<MyOffer[]> => {
      const rows = (await run(db().rpc("my_offers", { p_company: companyId }))) as Row[] | null;
      return (rows ?? []).map((r) => ({
        id: r.id as string,
        expiresAt: new Date(r.expires_at as string),
        startsAt: new Date(r.starts_at as string),
        endsAt: new Date(r.ends_at as string),
        customerName: r.customer_name as string,
        address: r.address as string,
        areaName: str(r.area_name),
      }));
    },
  });
}

export function useAnswerOffer(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { offerId: string; accept: boolean }): Promise<AcceptResult | "declined"> => {
      if (!v.accept) {
        await run(db().rpc("decline_offer", { p_offer: v.offerId }));
        return "declined";
      }
      return (await run(db().rpc("accept_offer", { p_offer: v.offerId }))) as AcceptResult;
    },
    onSuccess: () => Promise.all(["my-offers", "my-visits"].map((k) => qc.invalidateQueries({ queryKey: [k, companyId] }))),
  });
}

// ---------------------------------------------------------------- check-in

export function useCheckInOut(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { visitId: string; out: boolean }) => run(db().rpc(v.out ? "check_out" : "check_in", { p_visit: v.visitId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-visits", companyId] }),
  });
}

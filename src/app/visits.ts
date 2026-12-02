/**
 * Agreements (how often a site is cleaned) and the visits the database
 * generates from them. Generation itself runs in the database: on save, from
 * the planner's "Create visits" button and every night.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { addDays } from "@/lib/datetime";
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
}

const db = () => requireSupabase();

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
  };
}

/** Visits from Monday to Sunday of the week that starts on `monday`. */
export function useWeekVisits(companyId: string, monday: string) {
  return useQuery({
    queryKey: visitKeys.week(companyId, monday),
    queryFn: async (): Promise<Visit[]> => {
      const rows = await run(
        db()
          .from("visits")
          .select(
            "id, site_id, agreement_id, on_date, starts_at, ends_at, duration_min, cleaner_id, status, published_at, detached, site:sites(address, area_id, customer:customers(id, name))",
          )
          .eq("company_id", companyId)
          .gte("on_date", monday)
          .lte("on_date", addDays(monday, 6))
          .order("starts_at"),
      );
      return (rows ?? []).map(toVisit);
    },
  });
}

/** Fills the next four weeks from all agreements now. Resolves to how many visits were created. */
export function useGenerateVisits(companyId: string) {
  const done = useInvalidate(visitKeys.visits(companyId));
  return useMutation({
    mutationFn: async (): Promise<number> => (await run(db().rpc("generate_visits", { p_company: companyId, p_weeks: 4 }))) as number,
    onSuccess: done,
  });
}
